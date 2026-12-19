import monthlyReminder from '../src/monthlyReminder';
import birthdayRepository from '../src/repository/dynamodb';
import createPlatform from '../src/platforms/factory';
import logger from '../src/logger/logger';
import { Birthday } from '../src/repository/types';
import Platform from '../src/platforms/platform';

jest.mock('../src/repository/dynamodb', () => ({
  __esModule: true,
  default: {
    findByMonthDay: jest.fn(),
  },
}));

jest.mock('../src/platforms/factory');

jest.mock('../src/logger/logger', () => ({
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

const makeBirthday = (
  overrides: Partial<Birthday> &
    Pick<Birthday, 'name' | 'month' | 'day' | 'channelId' | 'userName'>
): Birthday => ({
  userId: overrides.channelId,
  ...overrides,
});

const createMockPlatform = () =>
  ({
    sendMessage: jest.fn().mockResolvedValue(undefined),
  }) as unknown as jest.Mocked<Platform>;

describe('monthlyReminder', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-03-01T00:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('queries by month only and sends grouped sorted monthly reminders per channel', async () => {
    const channel1Platform = createMockPlatform();
    const channel2Platform = createMockPlatform();
    (createPlatform as jest.Mock)
      .mockReturnValueOnce(channel1Platform)
      .mockReturnValueOnce(channel2Platform);

    (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce([
      makeBirthday({
        name: 'Bob',
        month: '03',
        day: '20',
        channelId: 'chat-1',
        userName: 'bryan',
      }),
      makeBirthday({
        name: 'Alice',
        month: '03',
        day: '05',
        channelId: 'chat-1',
        userName: 'bryan',
      }),
      makeBirthday({
        name: 'Charlie',
        month: '03',
        day: '12',
        channelId: 'chat-2',
        userName: 'alex',
      }),
    ]);

    await monthlyReminder();

    expect(birthdayRepository.findByMonthDay).toHaveBeenCalledWith({
      month: '03',
    });
    expect(createPlatform).toHaveBeenCalledWith('chat-1');
    expect(createPlatform).toHaveBeenCalledWith('chat-2');
    expect(channel1Platform.sendMessage).toHaveBeenCalledWith(
      'Hello @bryan\n*March*\n- Alice: Mar 5\n- Bob: Mar 20'
    );
    expect(channel2Platform.sendMessage).toHaveBeenCalledWith(
      'Hello @alex\n*March*\n- Charlie: Mar 12'
    );
    expect(logger.info).toHaveBeenCalledWith(
      'Completed sending monthly birthday reminders for 03'
    );
  });

  it.each([
    ['2026-01-01T00:00:00Z', '01'],
    ['2026-12-01T00:00:00Z', '12'],
  ])(
    'passes zero-padded month at year boundary (%s -> %s)',
    async (isoDate, expectedMonth) => {
      jest.setSystemTime(new Date(isoDate));
      (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce(
        []
      );

      await monthlyReminder();

      expect(birthdayRepository.findByMonthDay).toHaveBeenCalledWith({
        month: expectedMonth,
      });
    }
  );

  it('logs and returns early without sending messages when no birthdays exist', async () => {
    (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce([]);

    await monthlyReminder();

    expect(createPlatform).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'No monthly birthday reminders to send out for 03'
    );
  });

  it('logs error and does not throw when findByMonthDay fails', async () => {
    const dbError = new Error('DynamoDB query failed');
    (birthdayRepository.findByMonthDay as jest.Mock).mockRejectedValueOnce(
      dbError
    );

    await expect(monthlyReminder()).resolves.toBeUndefined();

    expect(createPlatform).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      'Error in monthlyReminder',
      dbError
    );
  });

  it('logs error and does not throw when sendMessage fails', async () => {
    const platform = createMockPlatform();
    const sendError = new Error('Telegram API error');
    platform.sendMessage.mockRejectedValueOnce(sendError);
    (createPlatform as jest.Mock).mockReturnValueOnce(platform);
    (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce([
      makeBirthday({
        name: 'Alice',
        month: '03',
        day: '05',
        channelId: 'chat-1',
        userName: 'bryan',
      }),
    ]);

    await expect(monthlyReminder()).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      'Error in monthlyReminder',
      sendError
    );
  });
});
