import { useEffect, useState, useCallback, useRef } from 'react';
import { Stack, Text, ScrollArea, Box, Card, Center, Loader, SimpleGrid, Group, Button, Badge } from '@mantine/core';
import { IconDownload, IconX, IconSelectAll } from '@tabler/icons-react';
import { type SGFileData } from '@/hooks/useSGFiles';
import { generateSpriteSheet, downloadBlob, type SpriteInfo } from '@/utils/spriteSheetExport';

interface ImageGridProps {
  selectedFile: SGFileData | null;
}

interface DecodedImage {
  id: number;
  dataUrl: string;
  width: number;
  height: number;
  error?: string;
}

interface BitmapGroup {
  bitmapId: number;
  name: string;
  images: DecodedImage[];
}

export function ImageGrid({ selectedFile }: ImageGridProps) {
  const [images, setImages] = useState<DecodedImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));

  const imageDataToDataURL = useCallback((imageData: ImageData): string => {
    const canvas = canvasRef.current;
    if (!canvas) {
      console.error('Canvas ref not available');
      return '';
    }

    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      console.error('Unable to get 2d context');
      return '';
    }

    ctx.putImageData(imageData, 0, 0);
    const dataUrl = canvas.toDataURL();
    if (!dataUrl || dataUrl === 'data:,') {
      console.error('Empty data URL generated');
    }
    return dataUrl;
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setImages([]);
      setSelectedIds(new Set());
      return;
    }

    const loadImages = async () => {
      setLoading(true);
      setImages([]);
      setSelectedIds(new Set());

      const decodedImages: DecodedImage[] = [];
      const totalImages = selectedFile.file.totalImageCount();

      for (let i = 0; i < totalImages; i++) {
        try {
          const imageData = await selectedFile.file.getImage(i);
          if (imageData) {
            const dataUrl = imageDataToDataURL(imageData);
            decodedImages.push({
              id: i,
              dataUrl,
              width: imageData.width,
              height: imageData.height,
            });
          } else {
            const errorMsg = selectedFile.file.errorMessage(i);
            decodedImages.push({
              id: i,
              dataUrl: '',
              width: 0,
              height: 0,
              error: errorMsg || 'Failed to load image',
            });
          }
        } catch (err) {
          decodedImages.push({
            id: i,
            dataUrl: '',
            width: 0,
            height: 0,
            error: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      }

      setImages(decodedImages);
      setLoading(false);
    };

    loadImages();
  }, [selectedFile, imageDataToDataURL]);

  if (!selectedFile) {
    return (
      <Center h="100%" w="100%">
        <Text c="dimmed">Select a file from the sidebar to view its images</Text>
      </Center>
    );
  }

  if (loading) {
    return (
      <Center h="100%" w="100%">
        <Stack align="center" gap="md">
          <Loader size="lg" />
          <div style={{ textAlign: 'center' }}>
            <Text fw={600} size="lg">Loading images...</Text>
            <Text c="dimmed" size="sm">
              Decoding {selectedFile.imageCount} images from {selectedFile.name}
            </Text>
          </div>
        </Stack>
      </Center>
    );
  }

  // Group images by bitmap
  const groupedImages: BitmapGroup[] = [];
  if (selectedFile) {
    const bitmapMap = new Map<number, DecodedImage[]>();

    images.forEach((img) => {
      const image = selectedFile.file.image(img.id);
      if (image) {
        const bitmapId = image.bitmapId();
        if (!bitmapMap.has(bitmapId)) {
          bitmapMap.set(bitmapId, []);
        }
        bitmapMap.get(bitmapId)!.push(img);
      }
    });

    bitmapMap.forEach((imgs, bitmapId) => {
      const bitmap = selectedFile.file.getBitmap(bitmapId);
      const name = bitmap ? selectedFile.file.getBitmapDescription(bitmapId) : `Bitmap ${bitmapId}`;
      groupedImages.push({ bitmapId, name, images: imgs });
    });
  }

  const handleImageClick = (img: DecodedImage, e: React.MouseEvent) => {
    // Toggle selection
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(img.id)) {
        next.delete(img.id);
      } else {
        next.add(img.id);
      }
      return next;
    });

    // Log image data on ctrl/cmd click for debugging
    if (e.ctrlKey || e.metaKey) {
      if (!selectedFile) return;
      const image = selectedFile.file.image(img.id);
      if (image) {
        console.log('=== Image Data ===');
        console.log('Image ID:', img.id);
        console.log('Bitmap ID:', image.bitmapId());
        console.log('Bitmap Name:', selectedFile.file.getBitmapDescription(image.bitmapId()));
        console.log('Dimensions:', `${img.width}x${img.height}`);
        console.log('---');
        console.log('Animation Sprite Count:', image.animationSpriteCount());
        console.log('Animation Offset:', `(${image.animationOffsetX()}, ${image.animationOffsetY()})`);
        console.log('Animation Speed ID:', image.animationSpeedId());
        console.log('Animation Can Reverse:', image.animationCanReverse());
        console.log('---');
        console.log('Invert Offset:', image.invertOffset());
        console.log('Full Description:', image.fullDescription());
        console.log('Error:', image.errorMessage() || 'None');
        console.log('==================');
      }
    }
  };

  const handleSelectGroup = (group: BitmapGroup) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      group.images.forEach((img) => {
        if (!img.error) {
          next.add(img.id);
        }
      });
      return next;
    });
  };

  const handleExport = async () => {
    if (!selectedFile || selectedIds.size === 0) return;

    setExporting(true);

    try {
      const sprites: SpriteInfo[] = [];

      for (const id of selectedIds) {
        const imageData = await selectedFile.file.getImage(id);
        const sgImage = selectedFile.file.image(id);

        if (imageData && sgImage) {
          console.log(`Sprite ${id}: ${imageData.width}x${imageData.height}, animOffset=(${sgImage.animationOffsetX()}, ${sgImage.animationOffsetY()}), animSpriteCount=${sgImage.animationSpriteCount()}, animSpeedId=${sgImage.animationSpeedId()}`);
          sprites.push({
            id,
            imageData,
            offsetX: sgImage.animationOffsetX(),
            offsetY: sgImage.animationOffsetY(),
            width: imageData.width,
            height: imageData.height,
          });
        }
      }

      // Sort by ID for consistent order
      sprites.sort((a, b) => a.id - b.id);

      // Log the calculated cell size
      console.log('=== Export Summary ===');
      console.log('Sprites:', sprites.map(s => `#${s.id} (${s.width}x${s.height}, offset=${s.offsetX},${s.offsetY})`));

      // Generate and download sprite sheet
      const blob = await generateSpriteSheet(sprites);
      const filename = `${selectedFile.name.replace(/\.[^.]+$/, '')}_spritesheet_${sprites.length}sprites.png`;
      downloadBlob(blob, filename);

    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const renderImageCard = (img: DecodedImage) => {
    const isSelected = selectedIds.has(img.id);
    return (
      <Card
        key={img.id}
        padding={0}
        withBorder
        style={{
          cursor: 'pointer',
          outline: isSelected ? '3px solid var(--mantine-color-blue-6)' : 'none',
          outlineOffset: '-3px',
          opacity: img.error ? 0.6 : 1,
        }}
        onClick={(e) => handleImageClick(img, e)}
      >
      <Card.Section>
        {img.error ? (
          <Box
            style={{
              aspectRatio: '1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 'var(--mantine-spacing-md)',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <Text size="xs" fw={600} mb={4}>Image {img.id}</Text>
              <Text size="xs" c="dimmed">{img.error}</Text>
            </div>
          </Box>
        ) : (
          <Box
            style={{
              aspectRatio: '1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'var(--mantine-color-gray-0)',
              padding: 'var(--mantine-spacing-xs)',
            }}
          >
            {img.dataUrl ? (
              <img
                src={img.dataUrl}
                alt={`Image ${img.id}`}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  imageRendering: 'pixelated',
                }}
                onError={(e) => {
                  console.error(`Failed to load image ${img.id}:`, e);
                  console.log('Data URL length:', img.dataUrl?.length);
                }}
              />
            ) : (
              <Text size="xs" c="dimmed">No data</Text>
            )}
          </Box>
        )}
      </Card.Section>
      <Card.Section p="xs" withBorder inheritPadding>
        <Text size="xs" fw={500} ta="center">#{img.id}</Text>
        {!img.error && (
          <Text size="xs" c="dimmed" ta="center">
            {img.width}x{img.height}
          </Text>
        )}
      </Card.Section>
    </Card>
    );
  };

  return (
    <Box h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
      <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-default-border)', flexShrink: 0 }}>
        <Text fw={600} size="lg">{selectedFile.name}</Text>
        <Text c="dimmed" size="sm">
          {images.length} images loaded in {groupedImages.length} groups
        </Text>
      </Box>

      {/* Selection toolbar */}
      {selectedIds.size > 0 && (
        <Box
          p="sm"
          style={{
            borderBottom: '1px solid var(--mantine-color-default-border)',
            backgroundColor: 'var(--mantine-color-blue-light)',
            flexShrink: 0,
          }}
        >
          <Group justify="space-between">
            <Group gap="sm">
              <Badge variant="filled" size="lg">
                {selectedIds.size} selected
              </Badge>
              <Button
                variant="subtle"
                size="xs"
                leftSection={<IconX size={14} />}
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </Button>
            </Group>
            <Button
              leftSection={<IconDownload size={16} />}
              onClick={handleExport}
              loading={exporting}
            >
              Export Sprite Sheet
            </Button>
          </Group>
        </Box>
      )}

      <ScrollArea style={{ flex: 1, minHeight: 0 }} type="auto">
        <Box p="md">
          {groupedImages.map((group) => (
            <Box key={group.bitmapId} mb="xl">
              <Box
                style={{
                  position: 'sticky',
                  top: 0,
                  backgroundColor: 'var(--mantine-color-body)',
                  zIndex: 10,
                  paddingTop: 'var(--mantine-spacing-md)',
                  paddingBottom: 'var(--mantine-spacing-md)',
                  marginTop: '-var(--mantine-spacing-md)',
                  marginBottom: 'var(--mantine-spacing-md)',
                  borderBottom: '2px solid var(--mantine-color-default-border)',
                }}
              >
                <Group justify="space-between" align="center">
                  <div>
                    <Text fw={600} size="md">{group.name}</Text>
                    <Text size="xs" c="dimmed">{group.images.length} images</Text>
                  </div>
                  <Button
                    variant="subtle"
                    size="xs"
                    leftSection={<IconSelectAll size={14} />}
                    onClick={() => handleSelectGroup(group)}
                  >
                    Select All
                  </Button>
                </Group>
              </Box>
              <SimpleGrid
                cols={{ base: 2, sm: 3, md: 4, lg: 6 }}
                spacing="md"
              >
                {group.images.map((img) => renderImageCard(img))}
              </SimpleGrid>
            </Box>
          ))}
        </Box>
      </ScrollArea>
    </Box>
  );
}
