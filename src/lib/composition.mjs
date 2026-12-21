function validNormalizedBox(box) {
  if (!box || !['x','y','width','height'].every(key => Number.isFinite(box[key]))) return false;
  if (box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0) return false;
  if (box.x > 1 || box.y > 1 || box.width > 1 || box.height > 1) return false;
  return box.x + box.width <= 1.001 && box.y + box.height <= 1.001;
}

/**
 * Builds non-destructive pins from normalized model-provided image coordinates.
 * Items without a valid model box remain available in the food list and do not
 * receive invented locations.
 */
export function createFoodPins(items = []) {
  return items.flatMap(item => {
    if (!validNormalizedBox(item?.boundingBox)) return [];
    return [{
      id: item.id,
      name: item.name,
      calories: item.nutrition?.calories ?? null,
      box: {
        x: Math.max(0, item.boundingBox.x),
        y: Math.max(0, item.boundingBox.y),
        width: Math.min(item.boundingBox.width, 1 - item.boundingBox.x),
        height: Math.min(item.boundingBox.height, 1 - item.boundingBox.y),
      },
    }];
  });
}

/**
 * Maps normalized coordinates from the original image to a rendered stage
 * using object-fit: contain geometry. Returns null for invalid dimensions or
 * malformed boxes; callers should then omit the overlay.
 */
export function mapNormalizedBoxToStage(box, imageWidth, imageHeight, stageWidth, stageHeight) {
  if (!validNormalizedBox(box)) return null;
  if (![imageWidth,imageHeight,stageWidth,stageHeight].every(value => Number.isFinite(value) && value > 0)) return null;
  const scale = Math.min(stageWidth / imageWidth, stageHeight / imageHeight);
  const renderedWidth = imageWidth * scale;
  const renderedHeight = imageHeight * scale;
  const offsetX = (stageWidth - renderedWidth) / 2;
  const offsetY = (stageHeight - renderedHeight) / 2;
  return {
    x: offsetX + box.x * renderedWidth,
    y: offsetY + box.y * renderedHeight,
    width: box.width * renderedWidth,
    height: box.height * renderedHeight,
  };
}
