import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
import Chunk from "../models/Chunk.model.js";

async function main() {
  await connectDB();

  const indexName = env.VECTOR_INDEX_NAME;
  const definition = {
    fields: [
      {
        type: "vector",
        path: "embedding",
        numDimensions: env.EMBEDDING_DIM,
        similarity: "cosine",
      },
      {
        type: "filter",
        path: "chapterNo",
      },
      {
        type: "filter",
        path: "source",
      },
    ],
  };

  try {
    // Ensure collection exists before creating an Atlas Search index.
    const existingCollections = await mongoose.connection.db
      .listCollections({ name: Chunk.collection.name })
      .toArray();
    if (existingCollections.length === 0) {
      await mongoose.connection.db.createCollection(Chunk.collection.name);
    }

    const existingIndexes = await Chunk.collection
      .listSearchIndexes(indexName)
      .toArray();

    if (existingIndexes.length > 0) {
      await Chunk.collection.updateSearchIndex(indexName, definition);
      console.info(
        `[vector-index] Updated Atlas Vector Search index "${indexName}" (numDimensions=${env.EMBEDDING_DIM}, similarity=cosine).`,
      );
    } else {
      await Chunk.collection.createSearchIndex({
        name: indexName,
        type: "vectorSearch",
        definition,
      });
      console.info(
        `[vector-index] Created Atlas Vector Search index "${indexName}" (numDimensions=${env.EMBEDDING_DIM}, similarity=cosine).`,
      );
    }
  } catch (error) {
    console.error(
      `[vector-index] Could not create Atlas Vector Search index "${indexName}": ${error.message}`,
    );
    console.info(
      "[vector-index] Note: Atlas Vector Search requires MongoDB Atlas (M0+ or Atlas Local). Retrieval will automatically fall back to in-Node cosine similarity when the index is unavailable.",
    );
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(`[vector-index] Fatal error: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
