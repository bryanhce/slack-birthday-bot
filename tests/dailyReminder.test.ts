import dailyReminder from '../src/dailyReminder';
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

describe('dailyReminder', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-03-05T00:01:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('sends grouped daily reminders per channel for matching birthdays', async () => {
    const channel1Platform = createMockPlatform();
    const channel2Platform = createMockPlatform();
    (createPlatform as jest.Mock)
      .mockReturnValueOnce(channel1Platform)
      .mockReturnValueOnce(channel2Platform);

    (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce([
      makeBirthday({
        name: 'Alice',
        month: '03',
        day: '05',
        channelId: 'chat-1',
        userName: 'bryan',
      }),
      makeBirthday({
        name: 'Bob',
        month: '03',
        day: '05',
        channelId: 'chat-1',
        userName: 'bryan',
      }),
      makeBirthday({
        name: 'Charlie',
        month: '03',
        day: '05',
        channelId: 'chat-2',
        userName: 'alex',
      }),
    ]);

    await dailyReminder();

    expect(birthdayRepository.findByMonthDay).toHaveBeenCalledWith({
      month: '03',
      day: '05',
    });
    expect(createPlatform).toHaveBeenCalledWith('chat-1');
    expect(createPlatform).toHaveBeenCalledWith('chat-2');
    expect(channel1Platform.sendMessage).toHaveBeenCalledWith(
      "Hello @bryan\n🥳 It's Alice's birthday today!\n🥳 It's Bob's birthday today!"
    );
    expect(channel2Platform.sendMessage).toHaveBeenCalledWith(
      "Hello @alex\n🥳 It's Charlie's birthday today!"
    );
    expect(logger.info).toHaveBeenCalledWith(
      'Completed sending daily birthday reminders for 03-05'
    );
  });

  it('logs and returns early without sending messages when no birthdays match', async () => {
    (birthdayRepository.findByMonthDay as jest.Mock).mockResolvedValueOnce([]);

    await dailyReminder();

    expect(birthdayRepository.findByMonthDay).toHaveBeenCalledWith({
      month: '03',
      day: '05',
    });
    expect(createPlatform).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'No daily birthday reminders to send out for 03-05'
    );
  });

  it('logs error and does not throw when findByMonthDay fails', async () => {
    const dbError = new Error('DynamoDB query failed');
    (birthdayRepository.findByMonthDay as jest.Mock).mockRejectedValueOnce(
      dbError
    );

    await expect(dailyReminder()).resolves.toBeUndefined();

    expect(createPlatform).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      'Error in dailyReminder',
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

    await expect(dailyReminder()).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith(
      'Error in dailyReminder',
      sendError
    );
  });
});
