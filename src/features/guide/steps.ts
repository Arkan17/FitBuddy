import type { GuideStep } from './Guide';

/** First-run tours, one per tab. Targets are `GuideTarget` ids on that screen. */
export const GUIDES = {
  today: [
    {
      target: 'today.meal',
      title: 'What to do right now',
      body: 'This card changes through the day. It shows the meal that’s due and what to eat. Tap “Yes, ate it” when you’re done.',
    },
    {
      target: 'today.progress',
      title: 'How today is going',
      body: 'The ring fills up as you finish things. Below it: calories, protein and water against today’s goal.',
    },
    {
      target: 'today.plan',
      title: 'Your whole day, in order',
      body: 'Meals, workout, water and small habits. Green tick means done. Red means it’s waiting for you to log it. Tap any row.',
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
