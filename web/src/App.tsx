import { useState, useEffect, useCallback } from 'react';
import { AppShell, Title, Text, Button, Container, Alert, Group } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { FileDropZone } from './components/FileDropZone';
import { FileList } from './components/FileList';
import { ImageGrid } from './components/ImageGrid';
import { useSGFiles, type SGFileData } from './hooks/useSGFiles';

function App() {
  const { files, loading, error, loadFiles, clearFiles } = useSGFiles();
  const [selectedFile, setSelectedFile] = useState<SGFileData | null>(null);

  // Update URL when selected file changes
  const handleSelectFile = useCallback((file: SGFileData | null) => {
    setSelectedFile(file);
    const url = new URL(window.location.href);
    if (file) {
      url.searchParams.set('file', file.name);
    } else {
      url.searchParams.delete('file');
    }
    window.history.replaceState({}, '', url.toString());
  }, []);

  // Auto-select file from URL when files are loaded
  useEffect(() => {
    if (files.length > 0 && !selectedFile) {
      const url = new URL(window.location.href);
      const fileName = url.searchParams.get('file');
      if (fileName) {
        const file = files.find(f => f.name === fileName);
        if (file) {
          setSelectedFile(file);
        }
      }
    }
  }, [files, selectedFile]);

  const handleFilesSelected = async (fileList: File[]) => {
    await loadFiles(fileList);
  };

  const handleClear = () => {
    clearFiles();
    handleSelectFile(null);
  };

  return (
    <AppShell
      header={{ height: 80 }}
      navbar={files.length > 0 ? { width: 320, breakpoint: 'sm' } : undefined}
      padding={0}
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <div>
            <Title order={2}>SG Reader Online</Title>
            <Text size="sm" c="dimmed">
              View image assets from Sierra city-building games
            </Text>
          </div>
          {files.length > 0 && (
            <Button variant="default" onClick={handleClear} leftSection={<IconX size={16} />}>
              Clear All
            </Button>
          )}
        </Group>
      </AppShell.Header>

      {files.length > 0 && (
        <AppShell.Navbar p="md">
          <FileList
            files={files}
            selectedFile={selectedFile}
            onSelectFile={handleSelectFile}
          />
        </AppShell.Navbar>
      )}

      <AppShell.Main>
        {files.length === 0 ? (
          <Container size="lg" style={{ paddingTop: '4rem' }}>
            <FileDropZone onFilesSelected={handleFilesSelected} loading={loading} />
            {error && (
              <Alert color="red" mt="md" title="Error">
                {error}
              </Alert>
            )}
          </Container>
        ) : (
          <div style={{ height: 'calc(100vh - 80px)', overflow: 'hidden' }}>
            <ImageGrid selectedFile={selectedFile} />
          </div>
        )}
      </AppShell.Main>
    </AppShell>
  );
}

export default App;
