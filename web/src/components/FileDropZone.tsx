import { useRef } from 'react';
import { Group, Text, rem, Stack, Button } from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { IconUpload, IconFolder, IconFile } from '@tabler/icons-react';

interface FileDropZoneProps {
  onFilesSelected: (files: File[]) => void;
  loading?: boolean;
}

export function FileDropZone({ onFilesSelected, loading = false }: FileDropZoneProps) {
  const directoryInputRef = useRef<HTMLInputElement>(null);

  const handleDirectorySelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  return (
    <Stack gap="md">
      <Dropzone
        onDrop={onFilesSelected}
        loading={loading}
        accept={['.sg2', '.sg3', '.555']}
        maxSize={100 * 1024 * 1024}
      >
        <Group justify="center" gap="xl" mih={220} style={{ pointerEvents: 'none' }}>
          <Dropzone.Accept>
            <IconUpload
              style={{ width: rem(52), height: rem(52), color: 'var(--mantine-color-blue-6)' }}
              stroke={1.5}
            />
          </Dropzone.Accept>
          <Dropzone.Reject>
            <IconFile
              style={{ width: rem(52), height: rem(52), color: 'var(--mantine-color-red-6)' }}
              stroke={1.5}
            />
          </Dropzone.Reject>
          <Dropzone.Idle>
            <IconUpload
              style={{ width: rem(52), height: rem(52), color: 'var(--mantine-color-dimmed)' }}
              stroke={1.5}
            />
          </Dropzone.Idle>

          <div>
            <Text size="xl" inline>
              Drop SG files here
            </Text>
            <Text size="sm" c="dimmed" inline mt={7}>
              Drag and drop .sg2, .sg3, or .555 files to load them
            </Text>
          </div>
        </Group>
      </Dropzone>

      <Group justify="center" gap="md">
        <Button
          leftSection={<IconFolder size={16} />}
          variant="default"
          onClick={() => directoryInputRef.current?.click()}
          disabled={loading}
        >
          Select Folder
        </Button>
      </Group>

      <input
        ref={directoryInputRef}
        type="file"
        {...({ webkitdirectory: "", directory: "" } as any)}
        style={{ display: 'none' }}
        onChange={handleDirectorySelect}
        disabled={loading}
      />
    </Stack>
  );
}
