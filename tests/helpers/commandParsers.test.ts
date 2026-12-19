import {
  parseAddCommand,
  parseRemoveCommand,
} from '../../src/helpers/commandParsers';
import logger from '../../src/logger/logger';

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

describe('parseAddCommand', () => {
  it('parses a standard single-word name and date', () => {
    expect(parseAddCommand('Alice #12-19')).toEqual({
      name: 'Alice',
      month: '12',
      day: '19',
    });
  });

  it('parses a multi-word name and date', () => {
    expect(parseAddCommand('Alice Bob #01-05')).toEqual({
      name: 'Alice Bob',
      month: '01',
      day: '05',
    });
  });

  it('trims surrounding spaces around name, #, month, day, and -', () => {
    expect(parseAddCommand('  Alice Bob  #  01 - 05  ')).toEqual({
      name: 'Alice Bob',
      month: '01',
      day: '05',
    });
  });

  it.each([
    '',
    '   ',
    'Alice 12-19',
    '#12-19',
    '   #12-19',
    'Alice #1219',
    'Alice #12-',
    'Alice #-19',
    'Alice #12-19-2020',
    'Alice #12 #19',
  ])('returns null and logs a warning for malformed input: %j', (input) => {
    expect(parseAddCommand(input)).toBeNull();
    expect(logger.warn).toHaveBeenCalledWith(`User input incorrect: ${input}`);
  });
});

describe('parseRemoveCommand', () => {
  it('returns a single-word name', () => {
    expect(parseRemoveCommand('Alice')).toBe('Alice');
  });

  it('returns a multi-word name preserving internal spaces', () => {
    expect(parseRemoveCommand('Alice Bob')).toBe('Alice Bob');
  });

  it('returns empty string for empty or whitespace-only input', () => {
    expect(parseRemoveCommand('')).toBe('');
    expect(parseRemoveCommand('   ')).toBe('');
  });

  it('trims tabs and newlines around the name', () => {
    expect(parseRemoveCommand('\t\n Alice Bob \n\t')).toBe('Alice Bob');
  });
});
