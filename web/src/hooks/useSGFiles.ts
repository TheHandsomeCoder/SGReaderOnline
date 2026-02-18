import { useState, useCallback } from 'react';
import { SGFile, FileRegistry } from '@/sgreader';

export interface SGFileData {
  file: SGFile;
  name: string;
  imageCount: number;
}

export function useSGFiles() {
  const [files, setFiles] = useState<SGFileData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback(async (fileList: File[]) => {
    setLoading(true);
    setError(null);

    try {
      // Clear previous file registry
      FileRegistry.clear();

      // Register all files first (for .555 file lookup)
      const buffers = new Map<string, ArrayBuffer>();
      for (const file of fileList) {
        const buffer = await file.arrayBuffer();
        buffers.set(file.name, buffer);
        FileRegistry.register(file.name, buffer);
      }

      // Load .sg2 and .sg3 files
      const sgFiles: SGFileData[] = [];
      for (const [filename, buffer] of buffers.entries()) {
        if (filename.toLowerCase().endsWith('.sg2') || filename.toLowerCase().endsWith('.sg3')) {
          const sgFile = new SGFile(filename, buffer.byteLength);
          try {
            await sgFile.load(buffer);
            sgFiles.push({
              file: sgFile,
              name: sgFile.basename(),
              imageCount: sgFile.totalImageCount(),
            });
          } catch (err) {
            console.error(`Failed to load ${filename}:`, err);
          }
        }
      }

      setFiles(sgFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load files');
      console.error('Error loading files:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearFiles = useCallback(() => {
    setFiles([]);
    FileRegistry.clear();
    setError(null);
  }, []);

  return {
    files,
    loading,
    error,
    loadFiles,
    clearFiles,
  };
}
