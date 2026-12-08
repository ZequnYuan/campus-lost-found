const User = require('./User');
const LMS = require('./lms');
const { isValidPasswordLength } = require('./validators');

describe('User class authentication (FR-01)', () => {
  let user;

  beforeEach(() => {
    // Arrange
    user = new User(1, 'john_doe', 'SecurePass123!', 'john@example.com');
    user.registerUser();
  });

  afterEach(() => {
    user = null;
  });

  test('TC-01: accepts valid username and password', () => {
    // Arrange
    user.setUsername('john_doe');
    user.setPassword('SecurePass123!');

    // Act
    const result = user.login();

    // Assert
    expect(result).toBe(true);
  });

  test('TC-04: rejects empty username (negative)', () => {
    // Arrange
    user.setUsername('');

    // Act
    const result = user.login();

    // Assert
    expect(result).toBe(false);
  });

  test('white-box: short password fails (< 8 chars)', () => {
    // Arrange
    user.setPassword('abc');

    // Act
    const result = user.login();

    // Assert
    expect(result).toBe(false);
  });

  test('TC-05: rejects wrong password (negative)', () => {
    // Arrange
    user.setPassword('WrongPassword!');

    // Act
    const result = user.login();

    // Assert
    expect(result).toBe(false);
  });

  test('TC-09: updates User password via setter before registration & login', () => {
    // Arrange
    const updatedUser = new User(2, 'john_doe', 'OldPass123!', 'john@example.com');
    updatedUser.setPassword('NewPass123!');
    updatedUser.registerUser();

    // Act
    const result = updatedUser.login();

    // Assert
    expect(result).toBe(true);
  });

  test('TC-10: rejects login attempt with empty password (negative)', () => {
    // Arrange
    user.setPassword('');

    // Act
    const result = user.login();

    // Assert
    expect(result).toBe(false);
  });
});

describe('LMS authentication and password boundaries (FR-01)', () => {
  let lms;

  beforeEach(() => {
    // Arrange
    lms = new LMS();
    lms.registerUser('student01', 'Pass123!');
  });

  afterEach(() => {
    lms = null;
  });

  test('TC-01: succeeds with valid 8-character password', () => {
    // Arrange
    const username = 'student01';
    const password = 'Pass123!';

    // Act
    const result = lms.login(username, password);

    // Assert
    expect(result).toBe(true);
  });

  test('TC-02: fails when password is too short (negative)', () => {
    // Arrange
    const username = 'student01';
    const shortPassword = 'abc';

    // Act
    const result = lms.login(username, shortPassword);

    // Assert
    expect(result).toBe(false);
  });

  test('TC-07: registers new user in LMS and verifies valid session login', () => {
    // Arrange
    lms.registerUser('new_user', 'ValidPass1!');

    // Act
    const result = lms.login('new_user', 'ValidPass1!');

    // Assert
    expect(result).toBe(true);
  });

  test('TC-08: rejects login attempt with unregistered username (negative)', () => {
    // Arrange
    const unregisteredUser = 'unknown_user';
    const password = 'ValidPass1!';

    // Act
    const result = lms.login(unregisteredUser, password);

    // Assert
    expect(result).toBe(false);
  });

  test.each([
    ['TC-02: just below min (7)', 'a'.repeat(7), false],
    ['TC-01: at min (8)', 'a'.repeat(8), true],
    ['TC-03: at max (20)', 'a'.repeat(20), true],
    ['TC-06: just above max (21)', 'a'.repeat(21), false],
  ])('Boundary check %s', (label, password, expected) => {
    // Arrange
    const input = password;

    // Act
    const actual = isValidPasswordLength(input);

    // Assert
    expect(actual).toBe(expected);
  });
});
