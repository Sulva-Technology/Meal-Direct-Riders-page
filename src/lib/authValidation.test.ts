import assert from 'node:assert/strict';
import {
  hasFormErrors,
  isValidEmail,
  validateCreateAccountForm,
  validateLoginForm,
  type CreateAccountFormValues,
} from './authValidation';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

function validSignupValues(): CreateAccountFormValues {
  return {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@mealdirect.com',
    phone: '+234 801 234 5678',
    gender: 'Female',
    password: 'password123',
    confirmPassword: 'password123',
  };
}

test('isValidEmail validates common valid and invalid email formats', () => {
  assert.equal(isValidEmail('rider@mealdirect.com'), true);
  assert.equal(isValidEmail('  rider.name+1@sub.domain.co  '), true);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('missing-tld@domain'), false);
  assert.equal(isValidEmail('missing@dot.c'), false);
});

test('validateLoginForm requires email and password and checks email format', () => {
  const emptyErrors = validateLoginForm({ email: '', password: '' });
  assert.equal(emptyErrors.email, 'Email address is required.');
  assert.equal(emptyErrors.password, 'Password is required.');
  assert.equal(hasFormErrors(emptyErrors), true);

  const badEmailErrors = validateLoginForm({ email: 'bad@email', password: 'secret' });
  assert.equal(badEmailErrors.email, 'Enter a valid email address.');
  assert.equal(badEmailErrors.password, undefined);

  const validErrors = validateLoginForm({ email: 'rider@mealdirect.com', password: 'secret' });
  assert.equal(hasFormErrors(validErrors), false);
});

test('validateCreateAccountForm requires all 7 fields', () => {
  const errors = validateCreateAccountForm({
    firstName: '  ',
    lastName: '',
    email: '',
    phone: '',
    gender: '',
    password: '',
    confirmPassword: '',
  });

  assert.equal(errors.firstName, 'First name is required.');
  assert.equal(errors.lastName, 'Last name is required.');
  assert.equal(errors.email, 'Email address is required.');
  assert.equal(errors.phone, 'Phone number is required.');
  assert.equal(errors.gender, 'Please select your gender.');
  assert.equal(errors.password, 'Password is required.');
  assert.equal(errors.confirmPassword, 'Confirm password is required.');
  assert.equal(hasFormErrors(errors), true);
});

test('validateCreateAccountForm enforces 8-character password and matching confirm password', () => {
  const shortPass = validateCreateAccountForm({
    ...validSignupValues(),
    password: 'short',
    confirmPassword: 'short',
  });
  assert.equal(shortPass.password, 'Password must be at least 8 characters.');
  assert.equal(shortPass.confirmPassword, undefined);

  const mismatch = validateCreateAccountForm({
    ...validSignupValues(),
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.password, undefined);
  assert.equal(mismatch.confirmPassword, 'Passwords do not match.');
});

test('validateCreateAccountForm passes when all fields are valid', () => {
  const errors = validateCreateAccountForm(validSignupValues());
  assert.equal(hasFormErrors(errors), false);
});
