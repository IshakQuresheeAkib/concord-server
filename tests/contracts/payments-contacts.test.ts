import { ObjectId } from 'mongodb';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/test-app.js';

describe('Payments and contact-requests contract', () => {
  it('POST /create-payment-intent requires auth and always charges canonical 50000 cents', async () => {
    const { app, issueAuthCookie, recordedPaymentAmounts } = createTestContext();

    const unauth = await request(app)
      .post('/create-payment-intent')
      .send({ price: 500 });
    expect(unauth.status).toBe(401);

    const ok = await request(app)
      .post('/create-payment-intent')
      .set('Cookie', [issueAuthCookie('buyer@example.com')])
      .send({ price: 1 });

    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ clientSecret: 'pi_test_secret_50000' });
    expect(recordedPaymentAmounts).toEqual([50000]);
  });

  it('POST /contact-request enforces ownership, forces Pending status, and fills missing biodata contacts', async () => {
    const { app, dbState, issueAuthCookie } = createTestContext({
      seed: {
        biodatas: [
          {
            BiodataId: 9,
            Name: 'Target Bio',
            BiodataType: 'Female',
            Age: 24,
            ContactEmail: 'target@example.com',
            MobileNumber: '01799999999',
          },
        ],
      },
    });

    const spoof = await request(app)
      .post('/contact-request')
      .set('Cookie', [issueAuthCookie('buyer@example.com')])
      .send({
        BiodataId: 9,
        Status: 'Approved',
        UserEmail: 'someoneelse@example.com',
      });
    expect(spoof.status).toBe(403);

    const missingTarget = await request(app)
      .post('/contact-request')
      .set('Cookie', [issueAuthCookie('buyer@example.com')])
      .send({
        BiodataId: 9999,
        Name: 'Spoof Name',
        ContactEmail: 'spoof@example.com',
        MobileNumber: '0000',
        UserEmail: 'buyer@example.com',
      });
    expect(missingTarget.status).toBe(404);

    const created = await request(app)
      .post('/contact-request')
      .set('Cookie', [issueAuthCookie('buyer@example.com')])
      .send({
        BiodataId: 9,
        Name: 'Tampered Name',
        ContactEmail: 'tampered@example.com',
        MobileNumber: '0000',
        Status: 'Approved',
        UserEmail: 'buyer@example.com',
      });
    expect(created.status).toBe(200);
    expect(created.body.insertedId).toBeTruthy();

    expect(dbState.contactRequests[0]).toMatchObject({
      BiodataId: 9,
      Name: 'Target Bio',
      ContactEmail: 'target@example.com',
      MobileNumber: '01799999999',
      Status: 'Pending',
      UserEmail: 'buyer@example.com',
    });
  });

  it('GET /contact-request fixes hang when missing, masks pending contacts for users, and requires admin for all-list', async () => {
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [
          { name: 'Admin', email: 'admin@example.com', role: 'admin' },
          { name: 'Buyer', email: 'buyer@example.com', role: 'user' },
        ],
        contactRequests: [
          {
            BiodataId: 1,
            Name: 'Pending Bio',
            ContactEmail: 'secret1@example.com',
            MobileNumber: '01711111111',
            Status: 'Pending',
            UserEmail: 'buyer@example.com',
          },
          {
            BiodataId: 2,
            Name: 'Approved Bio',
            ContactEmail: 'secret2@example.com',
            MobileNumber: '01722222222',
            Status: 'Approved',
            UserEmail: 'buyer@example.com',
          },
          {
            BiodataId: 3,
            Name: 'Rejected Bio',
            ContactEmail: 'secret3@example.com',
            MobileNumber: '01733333333',
            Status: 'Rejected',
            UserEmail: 'buyer@example.com',
          },
        ],
      },
    });

    const missingCheck = await request(app)
      .get('/contact-request?id=99&UserEmail=buyer@example.com')
      .set('Cookie', [issueAuthCookie('buyer@example.com')]);
    expect(missingCheck.status).toBe(200);
    expect(missingCheck.body).toEqual({});

    const foundCheck = await request(app)
      .get('/contact-request?id=1&UserEmail=buyer@example.com')
      .set('Cookie', [issueAuthCookie('buyer@example.com')]);
    expect(foundCheck.status).toBe(200);
    expect(foundCheck.body).toEqual({ message: 'requested' });

    const userList = await request(app)
      .get('/contact-request?UserEmail=buyer@example.com')
      .set('Cookie', [issueAuthCookie('buyer@example.com')]);
    expect(userList.status).toBe(200);
    expect(userList.body).toHaveLength(3);
    expect(userList.body[0].ContactEmail).toBeNull();
    expect(userList.body[0].MobileNumber).toBeNull();
    expect(userList.body[1].ContactEmail).toBe('secret2@example.com');
    expect(userList.body[1].MobileNumber).toBe('01722222222');
    expect(userList.body[2].ContactEmail).toBeNull();
    expect(userList.body[2].MobileNumber).toBeNull();

    const userListAllDenied = await request(app)
      .get('/contact-request')
      .set('Cookie', [issueAuthCookie('buyer@example.com')]);
    expect(userListAllDenied.status).toBe(401);

    const adminListAll = await request(app)
      .get('/contact-request')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(adminListAll.status).toBe(200);
    expect(adminListAll.body).toHaveLength(3);
    expect(adminListAll.body[0].ContactEmail).toBe('secret1@example.com');

    const adminScopedList = await request(app)
      .get('/contact-request?UserEmail=buyer@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(adminScopedList.status).toBe(200);
    expect(adminScopedList.body[0].ContactEmail).toBe('secret1@example.com');
  });

  it('PATCH /contact-request/:id requires admin and validates ObjectId', async () => {
    const reqId = new ObjectId().toHexString();
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [
          { name: 'Admin', email: 'admin@example.com', role: 'admin' },
          { name: 'Buyer', email: 'buyer@example.com', role: 'user' },
        ],
        contactRequests: [
          {
            _id: reqId,
            BiodataId: 1,
            Name: 'Pending Bio',
            ContactEmail: 'secret@example.com',
            MobileNumber: '01711111111',
            Status: 'Pending',
            UserEmail: 'buyer@example.com',
          },
        ],
      },
    });

    const userDenied = await request(app)
      .patch(`/contact-request/${reqId}`)
      .set('Cookie', [issueAuthCookie('buyer@example.com')])
      .send({ Status: 'Approved' });
    expect(userDenied.status).toBe(401);

    const badId = await request(app)
      .patch('/contact-request/bad-id')
      .set('Cookie', [issueAuthCookie('admin@example.com')])
      .send({ Status: 'Approved' });
    expect(badId.status).toBe(400);

    const approved = await request(app)
      .patch(`/contact-request/${reqId}`)
      .set('Cookie', [issueAuthCookie('admin@example.com')])
      .send({ Status: 'Approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.modifiedCount).toBe(1);
  });
});
