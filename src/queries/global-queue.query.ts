import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { PrintQueueService, GlobalQueueResponse } from "@/backend/print-queue.service";
import { uniqueFilamentTypes } from "@/utils/filament.util";
import type { ThumbnailInfo } from "@/backend/file-storage.service";

export const globalQueueQueryKey = "global-queue";

interface PlateView {
  jobId: number;
  fileName: string;
  filamentColors: string[];
  filamentTypes: string[];
  fileStorageId: string | null;
  thumbnails: ThumbnailInfo[];
  estimatedTimeSeconds?: number;
  filamentGrams?: number;
  skuCount: number;
  totalQueued: number;
  /** Every printer the plate is queued on, once, with its first queued job and how many copies it has */
  printers: Array<{
    printerId: number;
    printerName: string | undefined;
    queuePosition: number;
    jobId: number;
    count: number;
  }>;
}

interface GlobalQueuePlateView {
  totalJobs: number;
  totalPlates: number;
  plates: PlateView[];
}

export function transformToPlateView(response: GlobalQueueResponse): GlobalQueuePlateView {
  // Group items by fileName to create plate view
  const plateMap = new Map<string, PlateView>();

  response.items.forEach((item) => {
    if (!plateMap.has(item.fileName)) {
      plateMap.set(item.fileName, {
        jobId: item.jobId,
        fileName: item.fileName,
        filamentColors: [],
        filamentTypes: [],
        fileStorageId: null,
        thumbnails: [],
        skuCount: 1,
        totalQueued: 0,
        printers: [],
      });
    }

    const plate = plateMap.get(item.fileName)!;
    if (!plate.filamentColors.length && item.filamentColors?.length) {
      plate.filamentColors = item.filamentColors;
    }
    if (!plate.fileStorageId && item.fileStorageId) {
      plate.fileStorageId = item.fileStorageId;
      plate.thumbnails = item.thumbnails ?? [];
    }
    if (!plate.filamentTypes.length) {
      plate.filamentTypes = uniqueFilamentTypes(item.filamentType);
    }
    plate.estimatedTimeSeconds ||= item.estimatedTimeSeconds || undefined;
    plate.filamentGrams ||= item.filamentGrams || undefined;
    plate.totalQueued++;
    const printer = plate.printers.find((p) => p.printerId === item.printerId);
    if (!printer) {
      plate.printers.push({
        printerId: item.printerId,
        printerName: item.printerName,
        queuePosition: item.queuePosition,
        jobId: item.jobId,
        count: 1,
      });
    } else {
      printer.count++;
      // Send the first copy of the queue of that printer
      if (item.queuePosition < printer.queuePosition) {
        printer.queuePosition = item.queuePosition;
        printer.jobId = item.jobId;
      }
    }
  });

  const plates = Array.from(plateMap.values());

  return {
    totalJobs: response.totalCount,
    totalPlates: plates.length,
    plates,
  };
}

export const useGlobalQueueQuery = (enabled = true) => {
  return useQuery({
    queryKey: [globalQueueQueryKey],
    queryFn: async () => {
      const response = await PrintQueueService.getGlobalQueue();
      return transformToPlateView(response);
    },
    enabled,
    staleTime: 1000 * 30, // 30 seconds - queue changes frequently
    refetchInterval: 1000 * 60, // Refetch every minute
  });
};

export const useInvalidateGlobalQueue = () => {
  const queryClient = useQueryClient();

  return async () => {
    await queryClient.invalidateQueries({ queryKey: [globalQueueQueryKey] });
  };
};

