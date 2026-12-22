import type { PageData } from '../../../routes/routines/[id]/$types';

export type RoutineItem = PageData['items'][number];
export type PickableExercise = PageData['exercises'][number];
export type LastSet = PageData['lastWeights'][string][number];
