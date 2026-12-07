import 'dotenv/config';

// The e2e tests run against helpdesk_test, never the development database.
// ConfigModule does not overwrite a variable that is already set, so the app uses this URL.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('Set TEST_DATABASE_URL in api/.env (see .env.example).');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
