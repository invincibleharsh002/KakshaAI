import { z } from "zod";
import {
  buildFigureAltText,
  createFigureSpecSchemas,
  FIGURE_TYPES,
} from "../../../shared/figureSpec.schema.js";

const { figureSpecSchema, paramsSchemaByType } = createFigureSpecSchemas(z);

export {
  buildFigureAltText,
  FIGURE_TYPES,
  figureSpecSchema,
  paramsSchemaByType,
};
