import { useAppStore } from '@/store/app-store';
import { classBlockId } from '@/shared/schedule';
import type { ClassBlock, Task } from '@/types/models';

/** Görev bir dersin kopyasıysa ders tanımı. */
export function useClassBlock(task: Pick<Task, 'sourceRef'> | null | undefined): ClassBlock | undefined {
  const id = classBlockId(task?.sourceRef);
  return useAppStore((s) => (id ? s.blocks.find((b) => b.id === id) : undefined));
}

export const classHours = (b: Pick<ClassBlock, 'startTime' | 'endTime'>) => `${b.startTime}–${b.endTime}`;
