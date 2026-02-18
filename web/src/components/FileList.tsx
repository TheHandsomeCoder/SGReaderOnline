import { useState, useMemo } from 'react';
import { Stack, TextInput, Text, ScrollArea, Group, UnstyledButton, Box } from '@mantine/core';
import { IconSearch, IconPhoto } from '@tabler/icons-react';
import { type SGFileData } from '@/hooks/useSGFiles';

interface FileListProps {
  files: SGFileData[];
  selectedFile: SGFileData | null;
  onSelectFile: (file: SGFileData) => void;
}

export function FileList({ files, selectedFile, onSelectFile }: FileListProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) {
      return files;
    }
    const query = searchQuery.toLowerCase();
    return files.filter(file =>
      file.name.toLowerCase().includes(query)
    );
  }, [files, searchQuery]);

  return (
    <Stack gap={0} h="100%">
      <Box pb="md">
        <TextInput
          placeholder="Search files..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          leftSection={<IconSearch size={16} />}
        />
        <Text size="xs" c="dimmed" mt="xs">
          {filteredFiles.length} of {files.length} files
        </Text>
      </Box>

      <ScrollArea style={{ flex: 1 }}>
        {filteredFiles.length === 0 ? (
          <Text ta="center" py="xl" c="dimmed" size="sm">
            {files.length === 0 ? 'No files loaded' : 'No files match your search'}
          </Text>
        ) : (
          <Stack gap="xs">
            {filteredFiles.map((file, index) => (
              <UnstyledButton
                key={index}
                onClick={() => onSelectFile(file)}
                p="sm"
                style={{
                  borderRadius: 'var(--mantine-radius-md)',
                  backgroundColor: selectedFile === file
                    ? 'var(--mantine-color-blue-filled)'
                    : 'transparent',
                  color: selectedFile === file
                    ? 'var(--mantine-color-white)'
                    : 'inherit',
                }}
                styles={{
                  root: {
                    '&:hover': {
                      backgroundColor: selectedFile === file
                        ? 'var(--mantine-color-blue-filled-hover)'
                        : 'var(--mantine-color-default-hover)',
                    },
                  },
                }}
              >
                <Group gap="sm" wrap="nowrap">
                  <IconPhoto size={16} style={{ flexShrink: 0 }} />
                  <Box style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      size="sm"
                      fw={selectedFile === file ? 600 : 500}
                      truncate
                    >
                      {file.name}
                    </Text>
                    <Text
                      size="xs"
                      c={selectedFile === file ? 'white' : 'dimmed'}
                      opacity={selectedFile === file ? 0.8 : 1}
                    >
                      {file.imageCount} images
                    </Text>
                  </Box>
                </Group>
              </UnstyledButton>
            ))}
          </Stack>
        )}
      </ScrollArea>
    </Stack>
  );
}
