import { Router } from "express";
import { v4 as uuid } from "uuid";
import { userDb, packDb, templateDb, captionBoxDb } from "../db/database.js";
import { upload, getUploadsUrl } from "../utils/upload.js";
import { join } from "path";
import { getUploadsPath } from "../utils/upload.js";
import sharp from "sharp";
import { existsSync, unlinkSync } from "fs";

const router = Router();

// middleware to check if user is creator
const requireCreator = (req: any, res: any, next: any) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const userRow = userDb.getById((req.user as { id: string }).id);
  if (!userRow || userRow.is_creator !== 1) {
    return res.status(403).json({ error: "Creator access required" });
  }

  next();
};

// get all packs
router.get("/packs", requireCreator, (_req, res) => {
  const packs = packDb.getAll();
  res.json({ packs });
});

// get pack by id with templates
router.get("/packs/:id", requireCreator, (req, res) => {
  const pack = packDb.getById(req.params.id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  const templates = templateDb.getByPack(pack.id);
  const templatesWithBoxes = templates.map((template) => {
    const boxes = captionBoxDb.getByTemplate(template.id);
    return {
      ...template,
      captionBoxes: boxes,
      imageUrl: getUploadsUrl(template.image_path.split(/[/\\]/).pop() || ""),
    };
  });

  res.json({
    pack: {
      ...pack,
      templates: templatesWithBoxes,
    },
  });
});

// create pack
router.post("/packs", requireCreator, (req, res) => {
  const { name } = req.body;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return res.status(400).json({ error: "Pack name is required" });
  }

  const userId = (req.user as { id: string }).id;
  const pack = packDb.create({
    id: `pack_${Date.now()}_${uuid()}`,
    name: name.trim(),
    createdBy: userId,
  });

  res.json({ pack });
});

// update pack
router.patch("/packs/:id", requireCreator, (req, res) => {
  const pack = packDb.getById(req.params.id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  // check ownership
  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only edit your own packs" });
  }

  const { name } = req.body;
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return res.status(400).json({ error: "Pack name is required" });
  }

  const updated = packDb.update(pack.id, name.trim());
  res.json({ pack: updated });
});

// delete pack
router.delete("/packs/:id", requireCreator, (req, res) => {
  const pack = packDb.getById(req.params.id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  // check ownership
  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only delete your own packs" });
  }

  // delete associated templates and their images
  const templates = templateDb.getByPack(pack.id);
  for (const template of templates) {
    const imagePath = join(getUploadsPath(), template.image_path.split(/[/\\]/).pop() || "");
    if (existsSync(imagePath)) {
      try {
        unlinkSync(imagePath);
      } catch (error) {
        // ignore errors deleting files
      }
    }
  }

  packDb.delete(pack.id);
  res.json({ success: true });
});

// get template by id
router.get("/templates/:id", requireCreator, (req, res) => {
  const template = templateDb.getById(req.params.id);
  if (!template) {
    return res.status(404).json({ error: "Template not found" });
  }

  // Check ownership through pack
  const pack = packDb.getById(template.pack_id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only view templates in your own packs" });
  }

  const boxes = captionBoxDb.getByTemplate(template.id);
  res.json({
    template: {
      ...template,
      captionBoxes: boxes,
      imageUrl: getUploadsUrl(template.image_path.split(/[/\\]/).pop() || ""),
    },
  });
});

// create template
router.post("/packs/:packId/templates", requireCreator, upload.single("image"), async (req, res) => {
  const rawPackId = req.params.packId;
  if (!rawPackId || typeof rawPackId !== "string") {
    return res.status(400).json({ error: "Pack ID is required" });
  }
  const packId = rawPackId;
  const pack = packDb.getById(packId);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  // check ownership
  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only add templates to your own packs" });
  }

  if (!req.file) {
    return res.status(400).json({ error: "Image file is required" });
  }

  const { captionCount, name } = req.body;
  const count = Math.max(1, Math.min(5, parseInt(captionCount || "1", 10) || 1));
  const templateName = typeof name === "string" && name.trim().length > 0 
    ? name.trim().substring(0, 50) // Max 50 characters
    : null;

  try {
    // image size requirements
    const MIN_WIDTH = 400;
    const MIN_HEIGHT = 400;
    const MAX_HEIGHT = 1200;
    const TARGET_HEIGHT = 800; // preferred height for game display

    const imagePath = join(getUploadsPath(), req.file.filename);
    const metadata = await sharp(imagePath).metadata();
    
    let originalWidth = metadata.width || 0;
    let originalHeight = metadata.height || 0;

    // check minimum size
    if (originalWidth < MIN_WIDTH || originalHeight < MIN_HEIGHT) {
      // Clean up uploaded file
      if (existsSync(imagePath)) {
        try {
          unlinkSync(imagePath);
        } catch {
          // ignore
        }
      }
      return res.status(400).json({ 
        error: `Image too small. Minimum size is ${MIN_WIDTH}x${MIN_HEIGHT} pixels. Your image is ${originalWidth}x${originalHeight}.` 
      });
    }

    // calculate target dimensions - maintain aspect ratio
    let targetWidth = originalWidth;
    let targetHeight = originalHeight;

    // Scale to fit within max height while maintaining aspect ratio
    if (originalHeight > MAX_HEIGHT) {
      targetHeight = MAX_HEIGHT;
      targetWidth = Math.round((originalWidth * MAX_HEIGHT) / originalHeight);
    } else if (originalHeight < TARGET_HEIGHT) {
      // scale up to target height if smaller
      targetHeight = TARGET_HEIGHT;
      targetWidth = Math.round((originalWidth * TARGET_HEIGHT) / originalHeight);
    }

    // ensure we meet minimum dimensions (scale up if needed)
    if (targetWidth < MIN_WIDTH || targetHeight < MIN_HEIGHT) {
      const widthScale = MIN_WIDTH / targetWidth;
      const heightScale = MIN_HEIGHT / targetHeight;
      const scale = Math.max(widthScale, heightScale);
      targetWidth = Math.round(targetWidth * scale);
      targetHeight = Math.round(targetHeight * scale);
    }

    // resize image maintaining aspect ratio
    await sharp(imagePath)
      .resize(targetWidth, targetHeight, { 
        fit: "inside", // maintain aspect ratio, fit within dimensions
        withoutEnlargement: false // allow upscaling if needed
      })
      .toFile(imagePath + ".resized");
    
    // replace original with resized
    const fs = await import("fs/promises");
    await fs.rename(imagePath + ".resized", imagePath);

    // get final dimensions
    const finalMetadata = await sharp(imagePath).metadata();
    const finalWidth = finalMetadata.width || targetWidth;
    const finalHeight = finalMetadata.height || targetHeight;

    const template = templateDb.create({
      id: `template_${Date.now()}_${uuid()}`,
      packId,
      name: templateName,
      imagePath: req.file.filename,
      imageWidth: finalWidth,
      imageHeight: finalHeight,
      captionCount: count,
    });

    res.json({
      template: {
        ...template,
        imageUrl: getUploadsUrl(req.file.filename),
        captionBoxes: [],
      },
    });
  } catch (error) {
    // clean up uploaded file on error
    const imagePath = join(getUploadsPath(), req.file.filename);
    if (existsSync(imagePath)) {
      try {
        unlinkSync(imagePath);
      } catch {
        // ignore
      }
    }
    res.status(500).json({ error: "Failed to process image: " + (error as Error).message });
  }
});

// update template caption boxes
router.patch("/templates/:id/caption-boxes", requireCreator, (req, res) => {
  const template = templateDb.getById(req.params.id);
  if (!template) {
    return res.status(404).json({ error: "Template not found" });
  }

  // Check ownership through pack
  const pack = packDb.getById(template.pack_id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only edit templates in your own packs" });
  }

  const { captionBoxes } = req.body;
  if (!Array.isArray(captionBoxes)) {
    return res.status(400).json({ error: "captionBoxes must be an array" });
  }

  // validate boxes
  for (const box of captionBoxes) {
    if (
      typeof box.x !== "number" ||
      typeof box.y !== "number" ||
      typeof box.width !== "number" ||
      typeof box.height !== "number" ||
      typeof box.orderIndex !== "number"
    ) {
      return res.status(400).json({ error: "Invalid caption box format" });
    }
    // validate shape if provided
    if (box.shape && box.shape !== "rectangle" && box.shape !== "oval") {
      return res.status(400).json({ error: "Shape must be 'rectangle' or 'oval'" });
    }
    if (box.textColor && box.textColor !== "white" && box.textColor !== "black") {
      return res.status(400).json({ error: "textColor must be 'white' or 'black'" });
    }
  }

  // delete existing boxes and create new ones
  captionBoxDb.deleteByTemplate(template.id);
  const createdBoxes = captionBoxes.map((box: any) => {
    return captionBoxDb.create({
      id: `box_${Date.now()}_${uuid()}`,
      templateId: template.id,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      orderIndex: box.orderIndex,
      shape: box.shape || "rectangle",
      maxChars: Math.max(10, Math.min(150, box.maxChars || 80)),
      textColor: box.textColor === "black" ? "black" : "white",
    });
  });

  res.json({ captionBoxes: createdBoxes });
});

// delete template
router.delete("/templates/:id", requireCreator, (req, res) => {
  const template = templateDb.getById(req.params.id);
  if (!template) {
    return res.status(404).json({ error: "Template not found" });
  }

  // Check ownership through pack
  const pack = packDb.getById(template.pack_id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only delete templates in your own packs" });
  }

  // delete image file
  const imagePath = join(getUploadsPath(), template.image_path.split(/[/\\]/).pop() || "");
  if (existsSync(imagePath)) {
    try {
      unlinkSync(imagePath);
    } catch (error) {
      // ignore errors deleting files
    }
  }

  templateDb.delete(template.id);
  res.json({ success: true });
});

// update template name
router.patch("/templates/:id", requireCreator, (req, res) => {
  const template = templateDb.getById(req.params.id);
  if (!template) {
    return res.status(404).json({ error: "Template not found" });
  }

  // Check ownership through pack
  const pack = packDb.getById(template.pack_id);
  if (!pack) {
    return res.status(404).json({ error: "Pack not found" });
  }

  const userId = (req.user as { id: string }).id;
  if (pack.created_by !== userId) {
    return res.status(403).json({ error: "You can only edit templates in your own packs" });
  }

  const { name } = req.body;
  if (name !== undefined && name !== null && typeof name !== "string") {
    return res.status(400).json({ error: "Name must be a string or null" });
  }

  const updated = templateDb.update(template.id, {
    name: name === "" ? null : name,
  });

  if (!updated) {
    return res.status(500).json({ error: "Failed to update template" });
  }

  res.json({ template: updated });
});

export default router;

