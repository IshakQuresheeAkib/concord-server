import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/test-app.js';

describe('Biodatas and premium-requests contract', () => {
  it('GET /biodatas handles inclusive age bounds, mixed string/number Age, type=undefined, and strips PII', async () => {
    const { app } = createTestContext({
      seed: {
        biodatas: [
          {
            BiodataId: 1,
            Name: 'Sara',
            BiodataType: 'Female',
            Age: 18,
            PermanentDivision: 'Dhaka',
            ContactEmail: 'sara@example.com',
            MobileNumber: '01711111111',
          },
          {
            BiodataId: 2,
            Name: 'Nadia',
            BiodataType: 'Female',
            Age: '40',
            PermanentDivision: 'Dhaka',
            ContactEmail: 'nadia@example.com',
            MobileNumber: '01722222222',
          },
          {
            BiodataId: 3,
            Name: 'Tariq',
            BiodataType: 'Male',
            Age: 28,
            PermanentDivision: 'Sylhet',
            ContactEmail: 'tariq@example.com',
            MobileNumber: '01733333333',
          },
        ],
      },
    });

    const listRes = await request(app).get(
      '/biodatas?type=Female&minAge=18&maxAge=40&location=Dhaka',
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(2);
    expect(listRes.body[0].ContactEmail).toBeUndefined();
    expect(listRes.body[0].MobileNumber).toBeUndefined();

    const preLoadRes = await request(app).get('/biodatas?type=undefined');
    expect(preLoadRes.status).toBe(200);
    expect(preLoadRes.body).toEqual([]);
  });

  it('GET /biodatas-premium returns up to 6 sorted non-null biodatas without PII', async () => {
    const { app } = createTestContext({
      seed: {
        users: [
          { name: 'P1', email: 'p1@example.com', role: 'premium' },
          { name: 'P2', email: 'p2@example.com', role: 'premium' },
          { name: 'P3NoBiodata', email: 'p3@example.com', role: 'premium' },
        ],
        biodatas: [
          {
            BiodataId: 1,
            Name: 'Older',
            BiodataType: 'Male',
            Age: 32,
            ContactEmail: 'p1@example.com',
            MobileNumber: '111',
          },
          {
            BiodataId: 2,
            Name: 'Younger',
            BiodataType: 'Female',
            Age: 23,
            ContactEmail: 'p2@example.com',
            MobileNumber: '222',
          },
        ],
      },
    });

    const res = await request(app).get('/biodatas-premium');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].Name).toBe('Younger');
    expect(res.body[1].Name).toBe('Older');
    expect(res.body[0].ContactEmail).toBeUndefined();
    expect(res.body[0].MobileNumber).toBeUndefined();
  });

  it('GET /biodatas-count returns aggregate gender and premium statistics', async () => {
    const { app } = createTestContext({
      seed: {
        users: [{ name: 'P1', email: 'p1@example.com', role: 'premium' }],
        biodatas: [
          { BiodataId: 1, Name: 'M', BiodataType: 'Male', Age: 26, ContactEmail: 'm@x.com' },
          { BiodataId: 2, Name: 'F', BiodataType: 'Female', Age: 24, ContactEmail: 'f@x.com' },
        ],
      },
    });

    const res = await request(app).get('/biodatas-count');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totalBiodata: 2,
      maleBiodata: 1,
      femaleBiodata: 1,
      premiumBiodata: 1,
    });
  });

  it('POST /biodatas and PUT /biodatas require auth + ownership and allocate atomic BiodataId', async () => {
    const { app, dbState, issueAuthCookie } = createTestContext({
      seed: {
        biodatas: [
          {
            BiodataId: 10,
            Name: 'Existing',
            BiodataType: 'Male',
            Age: 29,
            ContactEmail: 'other@example.com',
          },
        ],
      },
    });

    const unauth = await request(app).post('/biodatas').send({ Name: 'New' });
    expect(unauth.status).toBe(401);

    const spoof = await request(app)
      .post('/biodatas')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Alice',
        BiodataType: 'Female',
        Age: '25',
        ContactEmail: 'other@example.com',
      });
    expect(spoof.status).toBe(403);

    const created = await request(app)
      .post('/biodatas')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Alice',
        BiodataType: 'Female',
        Age: '25',
        ExpectedPartnerAge: '28',
        PermanentDivision: 'Dhaka',
        ContactEmail: 'alice@example.com',
        MobileNumber: '01700000000',
      });
    expect(created.status).toBe(200);
    expect(created.body.insertedId).toBeTruthy();

    const aliceDoc = dbState.biodatas.find(
      (b) => b.ContactEmail === 'alice@example.com',
    );
    expect(aliceDoc?.BiodataId).toBe(11);
    expect(aliceDoc?.Age).toBe(25);

    const updated = await request(app)
      .put('/biodatas')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Alice Updated',
        BiodataType: 'Female',
        Age: '26',
        BiodataId: 999,
        ContactEmail: 'alice@example.com',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.modifiedCount).toBe(1);
    expect(
      dbState.biodatas.find((b) => b.ContactEmail === 'alice@example.com')
        ?.BiodataId,
    ).toBe(11);

    // Regression: EditBiodata.jsx omits untouched Select state (BiodataType) and sends DateOfBirth: "".
    const partialEdit = await request(app)
      .put('/biodatas')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Alice Partial Edit',
        Age: '27',
        DateOfBirth: '',
        ContactEmail: 'alice@example.com',
      });
    expect(partialEdit.status).toBe(200);
    expect(partialEdit.body.modifiedCount).toBe(1);
    const afterPartial = dbState.biodatas.find(
      (b) => b.ContactEmail === 'alice@example.com',
    );
    expect(afterPartial?.Name).toBe('Alice Partial Edit');
    expect(afterPartial?.BiodataType).toBe('Female');

    // Duplicate POST /biodatas for same user returns 409 conflict.
    const dupBiodata = await request(app)
      .post('/biodatas')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Alice Duplicate',
        BiodataType: 'Female',
        Age: '27',
        ContactEmail: 'alice@example.com',
      });
    expect(dupBiodata.status).toBe(409);
  });

  it('GET /biodatas/:email and GET /biodata-details/:id protect access and return CheckoutForm contact fields', async () => {
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [{ name: 'Admin', email: 'admin@example.com', role: 'admin' }],
        biodatas: [
          {
            BiodataId: 5,
            Name: 'Target',
            BiodataType: 'Male',
            Age: 30,
            ContactEmail: 'target@example.com',
            MobileNumber: '01812345678',
          },
        ],
      },
    });

    const otherDenied = await request(app)
      .get('/biodatas/target@example.com')
      .set('Cookie', [issueAuthCookie('intruder@example.com')]);
    expect(otherDenied.status).toBe(403);

    const ownerOk = await request(app)
      .get('/biodatas/target@example.com')
      .set('Cookie', [issueAuthCookie('target@example.com')]);
    expect(ownerOk.status).toBe(200);
    expect(ownerOk.body.BiodataId).toBe(5);

    const detailsOk = await request(app)
      .get('/biodata-details/5')
      .set('Cookie', [issueAuthCookie('viewer@example.com')]);
    expect(detailsOk.status).toBe(200);
    expect(detailsOk.body.ContactEmail).toBe('target@example.com');
    expect(detailsOk.body.MobileNumber).toBe('01812345678');

    const detailsUndef = await request(app)
      .get('/biodata-details/undefined')
      .set('Cookie', [issueAuthCookie('viewer@example.com')]);
    expect(detailsUndef.status).toBe(200);
    expect(detailsUndef.body).toBeNull();

    const detailsPartialNumeric = await request(app)
      .get('/biodata-details/5abc')
      .set('Cookie', [issueAuthCookie('viewer@example.com')]);
    expect(detailsPartialNumeric.status).toBe(200);
    expect(detailsPartialNumeric.body).toBeNull();

    const adminReadOther = await request(app)
      .get('/biodatas/target@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(adminReadOther.status).toBe(200);
    expect(adminReadOther.body.BiodataId).toBe(5);
  });

  it('premium-request endpoints keep HTTP 200 status=403 on duplicates and enforce admin on list/delete', async () => {
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [
          { name: 'Admin', email: 'admin@example.com', role: 'admin' },
          { name: 'User', email: 'user@example.com', role: 'user' },
        ],
      },
    });

    const first = await request(app)
      .post('/biodatas/admin/premium-request')
      .set('Cookie', [issueAuthCookie('user@example.com')])
      .send({ Name: 'User', Email: 'user@example.com', BiodataId: 3 });
    expect(first.status).toBe(200);
    expect(first.body.insertedId).toBeTruthy();

    const dup = await request(app)
      .post('/biodatas/admin/premium-request')
      .set('Cookie', [issueAuthCookie('user@example.com')])
      .send({ Name: 'User', Email: 'user@example.com', BiodataId: 3 });
    expect(dup.status).toBe(200);
    expect(dup.body).toEqual({ message: 'exist', status: 403 });

    const listDenied = await request(app)
      .get('/biodatas/admin/premium-request')
      .set('Cookie', [issueAuthCookie('user@example.com')]);
    expect(listDenied.status).toBe(401);

    const listAdmin = await request(app)
      .get('/biodatas/admin/premium-request')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(listAdmin.status).toBe(200);
    expect(listAdmin.body).toHaveLength(1);

    const delDenied = await request(app)
      .delete('/biodatas/admin/premium-request/user@example.com')
      .set('Cookie', [issueAuthCookie('user@example.com')]);
    expect(delDenied.status).toBe(401);

    const delAdmin = await request(app)
      .delete('/biodatas/admin/premium-request/user@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(delAdmin.status).toBe(200);
    expect(delAdmin.body.deletedCount).toBe(1);
  });
});
