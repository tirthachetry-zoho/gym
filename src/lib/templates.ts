import type { AssignmentKind } from './types'

export interface GymTemplate {
  id: string
  kind: AssignmentKind
  title: string
  subtitle: string
  tag: string
  content: string
}

/** Ready-made workout and diet charts a trainer can assign to any member. */
export const GYM_TEMPLATES: GymTemplate[] = [
  {
    id: 'beginner-full-body',
    kind: 'workout',
    title: 'Beginner full-body (3 days)',
    subtitle: 'General fitness and strength · Beginner',
    tag: 'Gym plan',
    content: [
      'Day 1 — Push: treadmill warm-up 5 min · incline push-ups 3×10 · dumbbell shoulder press 3×10 · tricep dips 3×8 · plank 3×30 sec',
      'Day 2 — Pull & legs: rowing 5 min · lat pulldown 3×10 · seated row 3×10 · bodyweight squats 3×12 · glute bridge 3×12',
      'Day 3 — Full body: cycling 5 min · goblet squat 3×10 · dumbbell bench press 3×10 · Romanian deadlift 3×10 · dead bug 3×10',
      'Finish every session with 10 minutes of stretching. Add 2.5 kg only when all reps feel easy.',
    ].join('\n'),
  },
  {
    id: 'fat-loss-starter',
    kind: 'workout',
    title: 'Fat-loss starter (4 days)',
    subtitle: 'Fat loss with strength · Beginner to intermediate',
    tag: 'Gym plan',
    content: [
      'Day 1 — Lower body + cardio: squats 3×12 · lunges 3×10 each leg · leg curl 3×12 · 15 min brisk incline walk',
      'Day 2 — Upper body + core: push-ups 4×10 · dumbbell rows 4×10 · shoulder press 3×10 · plank 3×40 sec',
      'Day 3 — Active recovery: 30–40 min brisk walk or cycling, plus stretching',
      'Day 4 — Full body circuit (3 rounds): 10 kettlebell swings · 10 step-ups · 10 ring rows · 30 sec jump rope · 60 sec rest',
      'Keep the walk on Day 3 easy. Aim for 7,000–10,000 steps daily and 150 minutes of easy cardio each week.',
    ].join('\n'),
  },
  {
    id: 'lean-muscle-split',
    kind: 'workout',
    title: 'Lean muscle split (4 days)',
    subtitle: 'Muscle gain · Intermediate',
    tag: 'Gym plan',
    content: [
      'Day 1 — Chest & triceps: bench press 4×8 · incline dumbbell press 3×10 · cable flyes 3×12 · rope pushdown 3×12',
      'Day 2 — Back & biceps: pull-ups 4×6–8 · barbell row 4×8 · lat pulldown 3×10 · dumbbell curls 3×12',
      'Day 3 — Legs: back squat 4×8 · Romanian deadlift 3×10 · leg press 3×12 · calf raises 4×15',
      'Day 4 — Shoulders & core: overhead press 4×8 · lateral raises 3×15 · face pulls 3×15 · hanging knee raises 3×12',
      'Add weight when you hit the top of the rep range with clean form. Sleep 7–8 hours.',
    ].join('\n'),
  },
  {
    id: 'strength-foundation',
    kind: 'workout',
    title: 'Strength foundation (2 days)',
    subtitle: 'Barbell basics · Beginner',
    tag: 'Gym plan',
    content: [
      'Day 1 — Squat focus: goblet squat 4×8 · dumbbell bench press 3×10 · seated row 3×10 · plank 3×30 sec',
      'Day 2 — Hinge focus: Romanian deadlift 4×8 · lat pulldown 3×10 · dumbbell shoulder press 3×10 · farmer carry 3×30 sec',
      'Rest at least one day between sessions. Film one work set a week to check your form.',
    ].join('\n'),
  },
  {
    id: 'diet-veg-high-protein',
    kind: 'diet',
    title: 'Veg high-protein Indian chart',
    subtitle: 'Vegetarian · High protein',
    tag: 'Veg',
    content: [
      'Early morning: 1 glass warm water + 6 soaked almonds',
      'Breakfast: 2 moong dal chillas + mint chutney + 1 glass milk',
      'Mid-morning: 1 bowl sprouts chaat with lemon',
      'Lunch: 2 roti + paneer bhurji (100 g) + dal + salad',
      'Evening: roasted chana 40 g or a protein shake with water',
      'Dinner: 1 bowl brown rice or 2 roti + rajma or chana curry + sauteed vegetables',
      'Target: about 70–90 g protein a day. Drink 3 litres of water.',
    ].join('\n'),
  },
  {
    id: 'diet-nonveg-high-protein',
    kind: 'diet',
    title: 'Non-veg high-protein chart',
    subtitle: 'Eggs and lean meat · High protein',
    tag: 'Non-veg',
    content: [
      'Early morning: 2 boiled eggs + 1 glass warm water',
      'Breakfast: 3 egg omelette with vegetables + 2 slices brown bread',
      'Mid-morning: 1 bowl curd or lassi without sugar',
      'Lunch: 1 bowl rice + fish curry (150 g) or chicken curry (150 g) + dal + salad',
      'Evening: 1 bowl chicken soup or 2 egg whites',
      'Dinner: 2 roti + grilled chicken or fish (150 g) + sauteed vegetables',
      'Keep fried snacks and sugary drinks to once a week.',
    ].join('\n'),
  },
  {
    id: 'diet-fat-loss-veg',
    kind: 'diet',
    title: 'Veg fat-loss chart',
    subtitle: 'Vegetarian · Calorie deficit',
    tag: 'Veg',
    content: [
      'Early morning: warm water with lemon + 5 soaked almonds',
      'Breakfast: 1 bowl vegetable oats or dalia + 1 glass buttermilk',
      'Mid-morning: 1 apple or guava',
      'Lunch: 1 bowl salad first + 2 roti + mixed dal + paneer or tofu (75 g)',
      'Evening: green tea + roasted makhana (1 small bowl)',
      'Dinner: vegetable soup + moong dal khichdi (small bowl) + curd',
      'Avoid sugar, fried food and late-night snacks. Walk 30 minutes daily.',
    ].join('\n'),
  },
  {
    id: 'diet-weight-gain',
    kind: 'diet',
    title: 'Healthy weight-gain chart',
    subtitle: 'Mixed · Calorie surplus',
    tag: 'Mixed',
    content: [
      'Early morning: 1 glass milk + 2 dates + 6 almonds',
      'Breakfast: 3 parathas (less oil) + curd + 1 banana',
      'Mid-morning: peanut butter sandwich or sprout chaat',
      'Lunch: 3 roti + dal + sabzi + curd + salad',
      'Evening: banana milkshake or egg bhurji (2 eggs) with toast',
      'Dinner: 1 bowl rice + rajma or chicken curry + ghee (1 tsp)',
      'Eat every 3 hours and add one extra snack on workout days.',
    ].join('\n'),
  },
]
