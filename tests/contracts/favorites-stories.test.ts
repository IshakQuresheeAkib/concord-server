import { ObjectId } from 'mongodb';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/test-app.js';

describe('Favorites and success-stories contract', () => {
  it('POST /favorites-biodata enforces auth/owner and returns HTTP 200 status=403 on duplicates', async () => {
    const { app, issueAuthCookie } = createTestContext();

    const unauth = await request(app)
      .post('/favorites-biodata')
      .send({ BiodataId: 1, userEmail: 'alice@example.com' });
    expect(unauth.status).toBe(401);

    const spoof = await request(app)
      .post('/favorites-biodata')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({ BiodataId: 1, userEmail: 'bob@example.com' });
    expect(spoof.status).toBe(403);

    const added = await request(app)
      .post('/favorites-biodata')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Sara',
        BiodataId: 4,
        PermanentDivision: 'Dhaka',
        Occupation: 'job',
        userEmail: 'alice@example.com',
      });
    expect(added.status).toBe(200);
    expect(added.body.insertedId).toBeTruthy();

    const dup = await request(app)
      .post('/favorites-biodata')
      .set('Cookie', [issueAuthCookie('alice@example.com')])
      .send({
        Name: 'Sara',
        BiodataId: 4,
        PermanentDivision: 'Dhaka',
        Occupation: 'job',
        userEmail: 'alice@example.com',
      });
    expect(dup.status).toBe(200);
    expect(dup.body).toEqual({ message: 'Exist', status: 403 });
  });

  it('GET /favorites-biodata and DELETE /favorites-biodata/:id enforce ownership', async () => {
    const favId = new ObjectId().toHexString();
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [{ name: 'Admin', email: 'admin@example.com', role: 'admin' }],
        favorites: [
          {
            _id: favId,
            BiodataId: 4,
            Name: 'Sara',
            PermanentDivision: 'Dhaka',
            Occupation: 'job',
            userEmail: 'alice@example.com',
          },
        ],
      },
    });

    const otherList = await request(app)
      .get('/favorites-biodata?email=alice@example.com')
      .set('Cookie', [issueAuthCookie('bob@example.com')]);
    expect(otherList.status).toBe(403);

    const ownerList = await request(app)
      .get('/favorites-biodata?email=alice@example.com')
      .set('Cookie', [issueAuthCookie('alice@example.com')]);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body).toHaveLength(1);

    const adminList = await request(app)
      .get('/favorites-biodata?email=alice@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(adminList.status).toBe(200);
    expect(adminList.body).toHaveLength(1);

    const badDeleteId = await request(app)
      .delete('/favorites-biodata/not-an-object-id')
      .set('Cookie', [issueAuthCookie('alice@example.com')]);
    expect(badDeleteId.status).toBe(400);

    const twelveCharInvalidId = await request(app)
      .delete('/favorites-biodata/twelvechars!')
      .set('Cookie', [issueAuthCookie('alice@example.com')]);
    expect(twelveCharInvalidId.status).toBe(400);

    const otherDelete = await request(app)
      .delete(`/favorites-biodata/${favId}`)
      .set('Cookie', [issueAuthCookie('bob@example.com')]);
    expect(otherDelete.status).toBe(403);

    const ownerDelete = await request(app)
      .delete(`/favorites-biodata/${favId}`)
      .set('Cookie', [issueAuthCookie('alice@example.com')]);
    expect(ownerDelete.status).toBe(200);
    expect(ownerDelete.body.deletedCount).toBe(1);
  });

  it('GET /success-stories returns public stories', async () => {
    const { app } = createTestContext({
      seed: {
        successStories: [
          {
            UserName: 'Couple One',
            Location: 'Dhaka',
            Review: 'Great match',
            MarriageDate: '2024-01-15',
            UserImage: 'https://example.com/1.jpg',
          },
        ],
      },
    });

    const res = await request(app).get('/success-stories');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].UserName).toBe('Couple One');
  });
});
