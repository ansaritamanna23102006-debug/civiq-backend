import { Router } from "express";
import { listCategories } from "../controllers/newsCategoryController.js";
import {
  getFeaturedNews,
  getLatestNews,
  getNewsByCategorySlug,
  getNewsBySlug,
  getRelatedNews,
  listNews,
} from "../controllers/newsController.js";
import { validatePublicNewsQuery, validateSlugParam } from "../validators/newsValidator.js";

const router = Router();

router.get("/", validatePublicNewsQuery, listNews);
router.get("/featured", validatePublicNewsQuery, getFeaturedNews);
router.get("/latest", validatePublicNewsQuery, getLatestNews);
router.get("/categories", listCategories);
router.get("/categories/:slug", validateSlugParam, validatePublicNewsQuery, getNewsByCategorySlug);
router.get("/:slug/related", validateSlugParam, getRelatedNews);
router.get("/:slug", validateSlugParam, getNewsBySlug);

export default router;
