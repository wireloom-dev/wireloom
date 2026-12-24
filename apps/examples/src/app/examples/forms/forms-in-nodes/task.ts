/** The data of a task. */
export interface Task {
  title: string;
  /** At least 1. */
  hours: number;
  done: boolean;
}
