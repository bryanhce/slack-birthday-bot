import isValidDate from '../../src/helpers/dateValidator';

jest.mock('../../src/logger/logger', () => ({
  __esModule: true,
  default: {
    warn: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    setContext: jest.fn(),
    clearContext: jest.fn(),
  },
}));

describe('isValidDate', () => {
  it.each([
    ['01', '01'],
    ['02', '28'],
    ['02', '29'],
    ['04', '30'],
    ['01', '31'],
    ['07', '31'],
    ['08', '31'],
    ['12', '31'],
  ])('accepts valid date %s-%s', (month, day) => {
    expect(isValidDate(month, day)).toBe(true);
  });

  it.each([
    ['1', '2'],
    ['123', '01'],
    ['ab', 'cd'],
    ['', ''],
  ])('rejects invalid format %j-%j', (month, day) => {
    expect(isValidDate(month, day)).toBe(false);
  });

  it.each([
    ['00', '10'],
    ['13', '01'],
    ['05', '00'],
    ['05', '32'],
  ])('rejects out-of-range date %s-%s', (month, day) => {
    expect(isValidDate(month, day)).toBe(false);
  });

  it.each([
    ['02', '30'],
    ['02', '31'],
    ['04', '31'],
    ['06', '31'],
    ['09', '31'],
    ['11', '31'],
  ])('rejects invalid month/day combination %s-%s', (month, day) => {
    expect(isValidDate(month, day)).toBe(false);
  });
});
