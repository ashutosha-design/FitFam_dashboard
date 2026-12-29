// The one-liners on the home page. Each day picks the next one in the list that fits.
import { type Day, type Days, dayStats, diff, isActive, today } from '../domain';

const ofTheDay = (lines: string[]) => lines[diff('2026-01-01', today()) % lines.length];

const STREAK = {
  rest: [
    'Rest day. The muscles are holding a meeting.',
    'Doing nothing, professionally.',
    'Recovery is where the magic clocks in.',
  ],
  none: [
    'Day one is the hardest. It is also only ten minutes.',
    'Every legend starts at zero. You are right on time.',
    'The dots are lonely. Send one over.',
  ],
  start: [
    'A streak is born. Please feed it daily.',
    'Two dots make a line. Lines go places.',
    'Good start. The sofa is getting nervous.',
  ],
  week: [
    'Habit loading. Do not switch off.',
    'Your excuses have filed for unemployment.',
    'You are now officially hard to stop.',
  ],
  strong: [
    'A full week and counting. Show-off.',
    'Your sofa has listed you as missing.',
    'At this point the streak is chasing you.',
  ],
  epic: [
    'Scientists would like a word.',
    'Even your alarm clock is impressed.',
    'Legend has it you still have not skipped.',
  ],
  risk: (n: number) => [
    `${n} ${n === 1 ? 'day' : 'days'} at stake. Ten minutes saves it.`,
    'Do not let a sofa end this.',
    'Your streak called. It wants a walk.',
  ],
};

export function streakLine(days: Days, streak: number): string {
  const day = days[today()];
  const active = isActive(day);
  if (day?.rest && !active) return ofTheDay(STREAK.rest);
  if (!streak) return ofTheDay(STREAK.none);
  if (!active) return ofTheDay(STREAK.risk(streak));
  return ofTheDay(streak < 3 ? STREAK.start : streak < 7 ? STREAK.week : streak < 14 ? STREAK.strong : STREAK.epic);
}

const LINES = {
  rest: [
    "Today's workout: horizontal. Execute with discipline.",
    'Even racing cars get pit stops.',
    'Rest day. Lift nothing heavier than a cup of tea.',
  ],
  done: [
    'Workout done. The sofa has been notified.',
    'You showed up today. Tomorrow is already jealous.',
    'Sweat dries. Smugness lasts all day.',
    'That counted. Stairs may now be described as easy.',
    'Done before the excuses finished loading.',
    'Your future knees just sent a thank-you note.',
    'Today: you 1, gravity 0.',
  ],
  streak: [
    'Your streak is alive. Feed it ten minutes.',
    'Another day, another dot. Go fill it in.',
    'Consistency looks good on you. So do those shoes.',
    'You have come this far. The sofa can wait an hour.',
    'Small steps, repeated until people ask what your secret is.',
    'Momentum is free. Shame to waste it.',
    'Yesterday you did it. Today has no excuse either.',
  ],
  fresh: [
    'A ten-minute walk beats a perfect plan.',
    'Fall seven times, stand up eight. It counts as squats.',
    'Nobody ever came back from a walk angrier.',
    'Start slow. Even the bullet train leaves from a standstill.',
    'Your shoes miss you. They said so.',
    'Muscles are like phones: use them, then charge them.',
    'Motivation is late today. Start without it.',
    'One push-up is infinitely more than none. That is maths.',
  ],
  tired: [
    'Short night. Be kind to yourself and take the gentle option.',
    'Even champions nap. Some of them professionally.',
    'Go easy today. Recovery is training in pyjamas.',
  ],
};

export function dailyLine(day: Day | undefined, streak: number): string {
  const s = dayStats(day);
  if (s.min >= 10) return ofTheDay(LINES.done);
  if (s.rest) return ofTheDay(LINES.rest);
  if (s.sleep && s.sleep.h < 6) return ofTheDay(LINES.tired);
  return ofTheDay(streak >= 2 ? LINES.streak : LINES.fresh);
}
