import { describe, expect, it } from 'vitest';
import { exerciseIconFor, exerciseIconKey } from './exerciseIcons';
import type { Exercise } from './types';

function exercise(
  name: string,
  overrides: Partial<Pick<Exercise, 'kind' | 'category' | 'muscle_group' | 'equipment'>> = {},
) {
  return {
    name,
    kind: 'strength' as const,
    category: 'other' as const,
    muscle_group: '',
    equipment: null,
    ...overrides,
  };
}

describe('exerciseIconKey', () => {
  it.each([
    ['Single-Arm Lat Pulldown (Machine)', 'single-arm-machine-lat-pulldown'],
    ['Single-Arm Cable Lat Pulldown', 'single-arm-cable-lat-pulldown'],
    ['Single-Arm Cable Biceps Curl', 'single-arm-cable-biceps-curl'],
    ['Single-Arm Cable Triceps Pushdown', 'single-arm-cable-triceps-pushdown'],
    ['Dumbbell Row', 'dumbbell-row'],
    ['Dumbbell Shoulder Press', 'dumbbell-shoulder-press'],
    ['Dumbbell Bench Press', 'dumbbell-bench-press'],
    ['Incline Dumbbell Press', 'incline-dumbbell-press'],
    ['Dumbbell Reverse Fly', 'dumbbell-reverse-fly'],
    ['Push-up', 'push-up'],
  ])('gives %s the third-batch movement and equipment illustration', (name, key) => {
    const movement = exercise(name);
    expect(exerciseIconKey(movement)).toBe(key);
    expect(exerciseIconFor(movement)).toContain(`${key}.webp`);
  });

  it.each([
    ['Single arm lat pulldown', 'Machine', 'single-arm-machine-lat-pulldown'],
    ['Single Arm Machine Lat Pull Down', 'Machine', 'single-arm-machine-lat-pulldown'],
    ['One-arm lat pull-down', 'Plate-loaded machine', 'single-arm-machine-lat-pulldown'],
    ['Unilateral lat pulldown', 'Cable machine', 'single-arm-cable-lat-pulldown'],
    ['Single arm lat pull down', 'Cable', 'single-arm-cable-lat-pulldown'],
    ['Single-arm biceps curl', 'Cable', 'single-arm-cable-biceps-curl'],
    ['One arm triceps push-down', 'Cable', 'single-arm-cable-triceps-pushdown'],
    ['Single-arm Row', 'Dumbbell', 'dumbbell-row'],
    ['Shoulder Press', 'Dumbbell', 'dumbbell-shoulder-press'],
    ['Flat Bench Press', 'Dumbbell', 'dumbbell-bench-press'],
    ['Incline Bench Press', 'Dumbbell', 'incline-dumbbell-press'],
    ['Rear Delt Fly', 'Dumbbell', 'dumbbell-reverse-fly'],
    ['Push ups', 'Bodyweight', 'push-up'],
  ])('uses the correct third-batch icon for %s on %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it.each([
    ['Cable Biceps Curl', 'Cable', 'biceps-curl'],
    ['Single-Arm Preacher Curl', 'Dumbbell', 'preacher-curl'],
    ['EZ Bar Preacher Curl', 'EZ bar', 'preacher-curl'],
    ['Single-Arm Cable Hammer Curl', 'Cable', 'biceps-curl'],
    ['Single-Arm Cable Leg Curl', 'Cable', 'hamstring-curl'],
    ['Chest-Supported Dumbbell Row', 'Dumbbell', 'seated-row'],
    ['Overhead Press', 'Barbell', 'overhead-press'],
    ['Incline Barbell Bench Press', 'Barbell', 'bench-press'],
  ])('keeps the different equipment or movement for %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it.each([
    ['Smith Machine Bench Press', 'smith-bench-press'],
    ['Smith Machine Shoulder Press', 'smith-shoulder-press'],
    ['Smith Machine Squat', 'smith-squat'],
    ['Machine Lat Pulldown', 'machine-lat-pulldown'],
    ['Cable Glute Kickback', 'cable-glute-kickback'],
    ['Cable Crunch', 'cable-crunch'],
    ['Straight-Arm Cable Pulldown', 'straight-arm-cable-pulldown'],
    ['Overhead Cable Triceps Extension', 'overhead-cable-triceps-extension'],
    ['Cable Lateral Raise', 'cable-lateral-raise'],
    ['Barbell Row', 'barbell-row'],
  ])('corrects the movement and equipment illustration for %s', (name, key) => {
    const movement = exercise(name);
    expect(exerciseIconKey(movement)).toBe(key);
    expect(exerciseIconFor(movement)).toContain(`${key}.webp`);
  });

  it.each([
    ['Bench Press', 'Smith machine', 'smith-bench-press'],
    ['Chest Press', 'Smith machine', 'smith-bench-press'],
    ['Shoulder Press', 'Smith machine', 'smith-shoulder-press'],
    ['Overhead Press', 'Smith machine', 'smith-shoulder-press'],
    ['Back Squat', 'Smith machine', 'smith-squat'],
    ['Lat Pulldown', 'Machine', 'machine-lat-pulldown'],
    ['Wide Lat Pull-down', 'Plate-loaded machine', 'machine-lat-pulldown'],
    ['Glute Kickback', 'Cable', 'cable-glute-kickback'],
    ['Kneeling Crunch', 'Cable', 'cable-crunch'],
    ['Straight Arm Pull-down', 'Cable machine', 'straight-arm-cable-pulldown'],
    ['Overhead Triceps Extension', 'Cable machine', 'overhead-cable-triceps-extension'],
    ['Lateral Raise', 'Cable', 'cable-lateral-raise'],
    ['Bent-over Row', 'Barbell', 'barbell-row'],
  ])('uses %s with %s equipment to select the second-batch icon', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it.each([
    ['Back Squat', 'Barbell', 'back-squat'],
    ['Lat Pulldown', 'Cable', 'lat-pulldown'],
    ['Crunch', 'Bodyweight', 'core'],
    ['Seated Ab Crunch Machine', 'Machine', 'ab-crunch-machine'],
    ['Overhead Dumbbell Triceps Extension', 'Dumbbell', 'triceps-pushdown'],
    ['Triceps Cable Kickback', 'Cable', 'triceps-pushdown'],
    ['Single-Arm Cable Pullover', 'Cable', 'lat-pulldown'],
    ['Band Row', 'Resistance band', 'seated-row'],
    ['High Row', 'Resistance band', 'seated-row'],
  ])('does not apply a second-batch icon to the different movement %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it.each([
    ['Machine Chest Press', 'machine-chest-press'],
    ['Machine Shoulder Press', 'machine-shoulder-press'],
    ['Machine Lateral Raise', 'machine-lateral-raise'],
    ['Seated Machine Row', 'machine-row'],
    ['Seated Leg Curl', 'seated-leg-curl'],
    ['Machine Hip Thrust', 'machine-hip-thrust'],
    ['Hip Abduction Machine', 'hip-abduction-machine'],
    ['Seated Calf Raise', 'seated-calf-raise'],
    ['Reverse Pec Deck', 'reverse-pec-deck'],
    ['Triceps Machine Extension', 'triceps-extension-machine'],
  ])('gives %s its own matching illustration', (name, key) => {
    const movement = exercise(name);
    expect(exerciseIconKey(movement)).toBe(key);
    expect(exerciseIconFor(movement)).toContain(`${key}.webp`);
  });

  it.each([
    ['Chest Press', 'machine-chest-press'],
    ['Narrow Chest Press', 'machine-chest-press'],
    ['Bench Press', 'machine-chest-press'],
    ['Shoulder Press', 'machine-shoulder-press'],
    ['Overhead Press', 'machine-shoulder-press'],
    ['Lateral Raise', 'machine-lateral-raise'],
    ['Chest-Supported Row', 'machine-row'],
    ['Seated Hamstring Curl', 'seated-leg-curl'],
    ['Hip Thrust', 'machine-hip-thrust'],
    ['Hip Abduction', 'hip-abduction-machine'],
    ['Seated Calf Raise', 'seated-calf-raise'],
    ['Rear Delt Fly', 'reverse-pec-deck'],
    ['Triceps Extension', 'triceps-extension-machine'],
  ])('uses the machine equipment field for %s', (name, key) => {
    expect(exerciseIconKey(exercise(name, { equipment: 'Machine' }))).toBe(key);
  });

  it.each([
    ['Lying Leg Curl', 'Machine', 'hamstring-curl'],
    ['Standing Calf Raise', 'Machine', 'calf-raise'],
    ['Pec Deck', 'Machine', 'pec-deck'],
    ['Barbell Bench Press', 'Barbell', 'bench-press'],
    ['Hip Thrust', 'Barbell', 'hip-thrust'],
    ['Seated Cable Row', 'Cable', 'seated-row'],
    ['Single-Arm Cable Row', 'Cable machine', 'seated-row'],
    ['Triceps Pushdown', 'Cable', 'triceps-pushdown'],
  ])('keeps the distinct existing illustration for %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it('matches normalized names and machine variants without treating cardio as a strength row', () => {
    expect(exerciseIconKey(exercise('  MACHINE   CHEST PRESS  '))).toBe('machine-chest-press');
    expect(exerciseIconKey(exercise('Plate-loaded Shoulder Press'))).toBe('machine-shoulder-press');
    expect(exerciseIconKey(exercise('Unilateral Row', { equipment: 'Selectorized' }))).toBe(
      'machine-row',
    );
    expect(exerciseIconKey(exercise('Reverse Pec Deck - single arm'))).toBe('reverse-pec-deck');
    expect(
      exerciseIconKey(exercise('Indoor rowing machine', { kind: 'cardio', equipment: 'Machine' })),
    ).toBe('rowing');
  });

  it('maps the new machine and lower-body illustrations', () => {
    expect(exerciseIconKey(exercise('Pec Deck'))).toBe('pec-deck');
    expect(exerciseIconKey(exercise('Hack Squat'))).toBe('hack-squat');
    expect(exerciseIconKey(exercise('Romanian Deadlift'))).toBe('romanian-deadlift');
    expect(exerciseIconKey(exercise('Seated Ab Crunch Machine'))).toBe('ab-crunch-machine');
  });

  it('uses the dedicated quad-and-calf incline walking image', () => {
    expect(
      exerciseIconKey(
        exercise('Incline Treadmill Walking', {
          kind: 'cardio',
          category: 'cardio',
          equipment: 'Treadmill',
        }),
      ),
    ).toBe('incline-walk');
  });

  it('maps cardio activities and custom exercise names to a useful fallback', () => {
    expect(exerciseIconKey(exercise('Cycling (Indoor)', { kind: 'cardio' }))).toBe('cycling');
    expect(exerciseIconKey(exercise('Outdoor rowing', { kind: 'cardio' }))).toBe('rowing');
    expect(
      exerciseIconKey(
        exercise('My custom quad movement', { category: 'lower', muscle_group: 'Quadriceps' }),
      ),
    ).toBe('back-squat');
    expect(exerciseIconKey(exercise('Custom cable extension', { muscle_group: 'Triceps' }))).toBe(
      'triceps-pushdown',
    );
  });

  it.each([
    ['Machine Neck Flexion', 'Neck flexors', 'Machine', 'neck-curl'],
    ['Plate Neck Flexion', 'Neck flexors', 'Weight plate', 'neck-curl'],
    ['Band Neck Flexion', 'Neck flexors', 'Resistance band', 'band-neck-curl'],
    ['Machine Lateral Neck Flexion', 'Lateral neck flexors', 'Machine', 'neck-side-curl'],
    ['Plate Lateral Neck Flexion', 'Lateral neck flexors', 'Weight plate', 'neck-side-curl'],
    ['Band Lateral Neck Flexion', 'Lateral neck flexors', 'Resistance band', 'band-neck-side-curl'],
    ['Machine Neck Extension', 'Neck extensors', 'Machine', 'neck-extension'],
    ['Plate Neck Extension', 'Neck extensors', 'Weight plate', 'neck-extension'],
    ['Band Neck Extension', 'Neck extensors', 'Resistance band', 'band-neck-extension'],
  ])('gives the catalogue movement %s its neck illustration', (name, muscle, equipment, key) => {
    const movement = exercise(name, { category: 'upper', muscle_group: muscle, equipment });
    expect(exerciseIconKey(movement)).toBe(key);
    expect(exerciseIconFor(movement)).toContain(`${key}.webp`);
  });

  it.each([
    ['Neck Curl', 'neck-curl'],
    ['Lying Neck Curl', 'neck-curl'],
    ['Weighted neck curls', 'neck-curl'],
    ['Side Neck Curl', 'neck-side-curl'],
    ['Lying Lateral Neck Flexion', 'neck-side-curl'],
    ['Reverse Neck Curl', 'neck-extension'],
    ['Lying Neck Extension', 'neck-extension'],
  ])('reads the neck direction from the name %s', (name, key) => {
    expect(exerciseIconKey(exercise(name))).toBe(key);
  });

  it('uses the neck muscle group when a custom name does not say the direction', () => {
    expect(exerciseIconKey(exercise('Harness raise', { muscle_group: 'Neck extensors' }))).toBe(
      'neck-extension',
    );
    expect(
      exerciseIconKey(exercise('Neck harness', { muscle_group: 'Lateral neck flexors' })),
    ).toBe('neck-side-curl');
    expect(exerciseIconKey(exercise('Neck harness'))).toBe('neck-curl');
  });

  it.each([
    ['Banded neck curl', null, 'band-neck-curl'],
    ['Band side neck curl', null, 'band-neck-side-curl'],
    ['Neck harness extension', 'Resistance band', 'band-neck-extension'],
    ['Neck harness extension', 'Weight plate', 'neck-extension'],
  ])('uses the band picture only for band neck work: %s with %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });

  it('keeps similar non-neck movements on their own illustrations', () => {
    expect(exerciseIconKey(exercise('Lateral Raise'))).toBe('lateral-raise');
    expect(exerciseIconKey(exercise('Back Extension Machine'))).toBe('back-extension');
    expect(exerciseIconKey(exercise('Hammer Curl'))).toBe('biceps-curl');
    expect(exerciseIconKey(exercise('Custom pulldown', { muscle_group: 'Lats' }))).toBe(
      'lat-pulldown',
    );
  });

  it.each([
    ['Handstand Push-up', 'Bodyweight', 'handstand-push-up'],
    ['Dumbbell Front Raise', 'Dumbbell', 'front-raise'],
    ['Barbell Upright Row', 'Barbell', 'upright-row'],
    ['Dumbbell Triceps Kickback', 'Dumbbell', 'dumbbell-kickback'],
    ['Inverted Row', 'Bodyweight', 'inverted-row'],
    ['Barbell Shrug', 'Barbell', 'barbell-shrug'],
    ['Dumbbell Shrug', 'Dumbbell', 'dumbbell-shrug'],
    ['Band Pull-Apart', 'Resistance band', 'band-pull-apart'],
    ["Farmer's Carry", 'Dumbbell', 'farmers-carry'],
    ['Step-up', 'Bodyweight', 'step-up'],
    ['Dumbbell Step-up', 'Dumbbell', 'step-up'],
    ['Dumbbell Walking Lunge', 'Dumbbell', 'dumbbell-lunge'],
    ['Dumbbell Lateral Lunge', 'Dumbbell', 'lateral-lunge'],
    ['Pistol Squat', 'Bodyweight', 'pistol-squat'],
    ['Wall Sit', 'Bodyweight', 'wall-sit'],
    ['Box Jump', 'Bodyweight', 'box-jump'],
    ['Sled Push', 'Sled', 'sled-push'],
    ['Nordic Hamstring Curl', 'Bodyweight', 'nordic-curl'],
    ['Cable Pull-Through', 'Cable', 'cable-pull-through'],
    ['Glute Bridge', 'Bodyweight', 'glute-bridge'],
    ['Superman', 'Bodyweight', 'superman'],
    ['Pallof Press', 'Cable', 'pallof-press'],
    ['Cable Woodchop', 'Cable', 'cable-woodchop'],
    ['Side Plank', 'Bodyweight', 'side-plank'],
    ['Russian Twist', 'Bodyweight', 'russian-twist'],
    ['Ab Wheel Rollout', 'Bodyweight', 'ab-wheel'],
    ['Sit-up', 'Bodyweight', 'sit-up'],
    ['Lying Leg Raise', 'Bodyweight', 'lying-leg-raise'],
    ['Dumbbell Side Bend', 'Dumbbell', 'dumbbell-side-bend'],
    ['Dead Bug', 'Bodyweight', 'dead-bug'],
    ['Bird Dog', 'Bodyweight', 'bird-dog'],
    ['Mountain Climber', 'Bodyweight', 'mountain-climber'],
    ['Kettlebell Swing', 'Kettlebell', 'kettlebell-swing'],
    ['Snatch', 'Barbell', 'olympic-lift'],
    ['Turkish Get-up', 'Kettlebell', 'turkish-get-up'],
    ['Medicine Ball Slam', 'Medicine ball', 'medicine-ball-slam'],
  ])('gives the catalogue movement %s its own illustration', (name, equipment, key) => {
    const movement = exercise(name, { equipment });
    expect(exerciseIconKey(movement)).toBe(key);
    expect(exerciseIconFor(movement)).toContain(`${key}.webp`);
  });

  it.each([
    ['Running (Indoor)', 'Treadmill', 'treadmill-running'],
    ['Hiking', 'Outdoor', 'hiking'],
    ['Elliptical', 'Machine', 'elliptical'],
    ['Swimming', 'Pool / Open water', 'swimming'],
    ['Ski Erg', 'Machine', 'ski-erg'],
    ['Jump Rope', 'Jump rope', 'jump-rope'],
    ['Battle Ropes', 'Battle ropes', 'battle-ropes'],
  ])('gives the cardio activity %s its own illustration', (name, equipment, key) => {
    const activity = exercise(name, { kind: 'cardio', category: 'cardio', equipment });
    expect(exerciseIconKey(activity)).toBe(key);
    expect(exerciseIconFor(activity)).toContain(`${key}.webp`);
  });

  it.each([
    ['Running', 'Outdoor / Treadmill', 'running'],
    ['Outdoor run', null, 'running'],
    ['Air Bike', 'Stationary Bike', 'cycling'],
    ['Treadmill walk', 'Treadmill', 'incline-walk'],
    ['Incline treadmill run', 'Treadmill', 'treadmill-running'],
  ])('keeps the cardio picture that fits %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { kind: 'cardio', equipment }))).toBe(key);
  });

  it.each([
    // The closest existing picture, not whatever part of the name happens to match.
    ['T-Bar Row', 'Machine', 'barbell-row'],
    ['Rack Pull', 'Barbell', 'deadlift'],
    ['Muscle-up', 'Bodyweight', 'pull-up'],
    ['Dead Hang', 'Bodyweight', 'pull-up'],
    ['Good Morning', 'Barbell', 'romanian-deadlift'],
    ['Hip Adduction Machine', 'Machine', 'hip-abduction-machine'],
    ['Arnold Press', 'Dumbbell', 'dumbbell-shoulder-press'],
    ['Burpee', 'Bodyweight', 'push-up'],
    ['Bench Dip', 'Bodyweight', 'dips'],
    ['Hanging Knee Raise', 'Bodyweight', 'hanging-leg-raise'],
    // People's own names for these movements.
    ['Barbell step ups', 'Barbell', 'step-up'],
    ['Reverse lunges', 'Barbell', 'dumbbell-lunge'],
    ['Trap bar shrugs', 'Trap bar', 'dumbbell-shrug'],
    ['Farmers walk', 'Kettlebell', 'farmers-carry'],
    ['Band pallof press', 'Resistance band', 'pallof-press'],
    // Similar names that are other movements.
    ['Snatch-grip deadlift', 'Barbell', 'deadlift'],
    ['Barbell Glute Bridge', 'Barbell', 'hip-thrust'],
    ['Plank', 'Bodyweight', 'core'],
    ['Triceps Cable Kickback', 'Cable', 'triceps-pushdown'],
  ])('picks a sensible illustration for %s', (name, equipment, key) => {
    expect(exerciseIconKey(exercise(name, { equipment }))).toBe(key);
  });
});
