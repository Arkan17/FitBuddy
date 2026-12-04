import type { GuideStep } from './Guide';

/** First-run tours, one per tab. Targets are `GuideTarget` ids on that screen. */
export const GUIDES = {
  today: [
    {
      target: 'today.header',
      title: 'Your day at a glance',
      body: 'The flame is your streak: days in a row you did something healthy. Tap the person icon for your profile and settings.',
    },
    {
      target: 'today.meal',
      title: 'What to eat right now',
      body: 'This card changes through the day. It shows the meal that’s due and what’s on your plate. Tick what you ate, or tap Swap for something else.',
    },
    {
      target: 'today.energy',
      title: 'Calories and protein',
      body: 'How much you’ve eaten against today’s target. It fills up as you log meals. Tap it for the full food log.',
    },
    {
      target: 'today.workout',
      title: 'Today’s workout',
      body: 'Your session for today, sized to your level. Start the guided workout, or mark it done if you trained on your own.',
    },
    {
      target: 'today.rail',
      title: 'Everything else, one swipe away',
      body: 'Swipe sideways for water, steps, habits, protein ideas, your streak, program and buddies. Tap a tile to open it.',
    },
  ],
  food: [
    {
      target: 'food.header',
      title: 'Log anything you ate',
      body: 'Ate something that’s not on your plan? Tap Add food and pick what you had, so your totals stay right.',
    },
    {
      target: 'food.days',
      title: 'Go back a day',
      body: 'Forgot to log yesterday? Pick the day here and fix it.',
    },
    {
      target: 'food.summary',
      title: 'Today so far',
      body: 'Calories and protein you’ve eaten against your plan, and how many plan items are done.',
    },
    {
      target: 'food.tools',
      title: 'Kitchen helpers',
      body: 'Family kitchen tells you how much to cook for everyone. Vrat & roza adjusts your plan on fasting days. Mandi list shows what to buy.',
    },
    {
      target: 'food.plan',
      title: 'Your meal plan',
      body: 'Every meal of the day with its plate. Mark items eaten, or tap “Didn’t eat” to get a swap.',
    },
  ],
  train: [
    {
      target: 'train.week',
      title: 'Your training week',
      body: 'Your workout alarm and which days you train. Tap the week to see your workout history.',
    },
    {
      target: 'train.today',
      title: 'Today’s session',
      body: 'Tap Start guided workout for a timer and voice cues, set by set. Already trained? Tap Done.',
    },
    {
      target: 'train.exercises',
      title: 'Learn each move',
      body: 'Tap any exercise to see how to do it and which muscles it works.',
    },
    {
      target: 'train.build',
      title: 'Make it yours',
      body: 'Build your own workout from exercises that suit your equipment, whenever you want something different.',
    },
  ],
  habits: [
    {
      target: 'habits.days',
      title: 'Pick a day',
      body: 'Habits are tracked per day. Go back to fill in a day you missed, or tap the calendar for your history.',
    },
    {
      target: 'habits.grid',
      title: 'Small daily habits',
      body: 'One tap ticks a habit. Each one counts towards your streak.',
    },
    {
      target: 'habits.counters',
      title: 'Water and sleep',
      body: 'Use + and − to log glasses of water and hours of sleep.',
    },
    {
      target: 'habits.weight',
      title: 'Weight',
      body: 'Weigh in once a week at the same time of day. We use it to fine-tune your calories.',
    },
  ],
  coach: [
    {
      target: 'coach.header',
      title: 'Your coach, in your language',
      body: 'Switch between English and Hinglish here. The coach uses your own plan and works offline.',
    },
    {
      target: 'coach.now',
      title: 'Right now',
      body: 'The one thing worth doing at this moment, based on the time and what you’ve logged.',
    },
    {
      target: 'coach.cards',
      title: 'Quick help',
      body: 'Tap a card for answers to common questions: what to eat, more protein, a missed workout, eating out and more.',
    },
    {
      target: 'coach.ask',
      title: 'Ask anything',
      body: 'Type a question like “Is rice okay at night?” and get an answer that fits your plan.',
    },
  ],
} satisfies Record<string, GuideStep[]>;
