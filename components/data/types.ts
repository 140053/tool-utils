import type { Dataset, OpResult } from "@/lib/data-core";

/** Applies one data operation to the current dataset, with progress message, undo and step log handled by the caller. */
export type RunOp = (label: string, fn: (ds: Dataset) => OpResult) => Promise<void>;
