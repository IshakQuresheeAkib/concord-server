import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

vi.mock('dotenv/config', () => ({}));

const VERCEL_EXPRESS_IMPORT_REGEX =
  /(?:from|require|import)\s*(?:\(\s*)?["']express["']\s*(?:\))?/g;
const VERCEL_EXPRESS_FILENAMES = [
  'app',
  'index',
  'server',
  'src/app',
  'src/index',
  'src/server',
] as const;
const VERCEL_EXPRESS_EXTENSIONS = [
  'js',
  'cjs',
  'mjs',
  'ts',
  'cts',
  'mts',
] as const;

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      files.push(fullPath.replace(/\\/g, '/'));
    }
  }

  return files;
}

describe('Vercel Express deployment compatibility', () => {
  it(
    'compiles all src files cleanly when ts.resolveModuleName omits resolutionMode',
    () => {
    const cwd = process.cwd();
    const tsconfigPath = path.resolve(cwd, 'tsconfig.json').replace(/\\/g, '/');
    const configResult = ts.readConfigFile(tsconfigPath, (file) =>
      ts.sys.readFile(file),
    );
    const rawConfig = configResult.config as {
      compilerOptions?: Record<string, unknown>;
      files?: string[];
      include?: string[];
    };

    const patchedConfig = {
      ...rawConfig,
      files: [],
      include: [],
      compilerOptions: {
        ...rawConfig.compilerOptions,
        sourceMap: true,
        inlineSourceMap: false,
        inlineSources: true,
        declaration: false,
        noEmit: false,
        outDir: '$$ts-node$$',
      },
    };

    const parsed = ts.parseJsonConfigFileContent(
      patchedConfig,
      ts.sys,
      path.dirname(tsconfigPath),
      undefined,
      tsconfigPath,
    );

    const srcFiles = collectTsFiles(path.resolve(cwd, 'src'));
    const fileVersions = new Map<string, number>();
    const fileContents = new Map<string, string>();

    const serviceHost: ts.LanguageServiceHost = {
      getScriptFileNames: () => Array.from(fileVersions.keys()),
      getScriptVersion: (fileName) => String(fileVersions.get(fileName) ?? ''),
      getScriptSnapshot: (fileName) => {
        let contents = fileContents.get(fileName);
        if (contents === undefined) {
          contents = ts.sys.readFile(fileName);
          if (contents === undefined) {
            return undefined;
          }
          fileVersions.set(fileName, 1);
          fileContents.set(fileName, contents);
        }
        return ts.ScriptSnapshot.fromString(contents);
      },
      readFile: (fileName) => ts.sys.readFile(fileName),
      readDirectory: (rootDir, extensions, excludes, includes, depth) =>
        ts.sys.readDirectory(rootDir, extensions, excludes, includes, depth),
      getDirectories: (dirName) => ts.sys.getDirectories(dirName),
      fileExists: (fileName) => ts.sys.fileExists(fileName),
      directoryExists: (dirName) => ts.sys.directoryExists(dirName),
      getNewLine: () => ts.sys.newLine,
      useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
      getCurrentDirectory: () => cwd,
      getCompilationSettings: () => parsed.options,
      getDefaultLibFileName: () => ts.getDefaultLibFilePath(parsed.options),
      // Mirrors @vercel/node's ts.resolveModuleName call without resolutionMode.
      resolveModuleNameLiterals: (moduleLiterals, containingFile) =>
        moduleLiterals.map((literal) =>
          ts.resolveModuleName(
            literal.text,
            containingFile,
            parsed.options,
            ts.sys,
          ),
        ),
    };

    const registry = ts.createDocumentRegistry(
      ts.sys.useCaseSensitiveFileNames,
      cwd,
    );
    const service = ts.createLanguageService(serviceHost, registry);

    const ignoredCodes = new Set([6059, 18002, 18003]);
    const diagnostics: ts.Diagnostic[] = [];

    for (const file of srcFiles) {
      fileVersions.set(file, 1);
      fileContents.set(file, fs.readFileSync(file, 'utf8'));
    }

    for (const file of srcFiles) {
      const fileDiagnostics = service
        .getSemanticDiagnostics(file)
        .concat(service.getSyntacticDiagnostics(file))
        .filter((diag) => !ignoredCodes.has(diag.code));
      diagnostics.push(...fileDiagnostics);
    }

    const formatted = ts.formatDiagnostics(diagnostics, {
      getNewLine: () => '\n',
      getCurrentDirectory: () => cwd,
      getCanonicalFileName: (fileName) => fileName,
    });

    expect(formatted).toBe('');
    },
    15_000,
  );

  it('resolves src/index.ts as the @vercel/express entrypoint and exports an Express app', async () => {
    const cwd = process.cwd();
    const candidates = VERCEL_EXPRESS_FILENAMES.flatMap((name) =>
      VERCEL_EXPRESS_EXTENSIONS.map((ext) => `${name}.${ext}`),
    );

    const matched = candidates.filter((candidate) => {
      const fullPath = path.resolve(cwd, candidate);
      if (!fs.existsSync(fullPath)) {
        return false;
      }
      const source = fs.readFileSync(fullPath, 'utf8');
      return source.match(VERCEL_EXPRESS_IMPORT_REGEX) !== null;
    });

    expect(matched[0]).toBe('src/index.ts');

    const mod = await import('../../src/index.js');
    expect(typeof mod.default).toBe('function');
    expect(typeof mod.default.use).toBe('function');
  });
});
