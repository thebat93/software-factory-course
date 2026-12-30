import { db } from "~/db";
import { getLandingPage, type Db } from "./lib/landing-page";

export type {
  FeaturedCourse,
  LandingPage,
  LandingStats,
} from "./lib/landing-page";

/**
 * The landing page's data bound to a database. The app uses `landingPage`,
 * which reads the app database; tests build their own against a test
 * database.
 */
export function createLandingPage(database: Db) {
  return {
    /**
     * The newest published courses (at most three, newest first, each with
     * its lesson count) and the figures in the stats strip. Drafts and
     * archived courses count nowhere.
     */
    get() {
      return getLandingPage(database);
    },
  };
}

// Pure so a route importing this only for its loader doesn't pull the
// database into the client bundle (see `~/db`).
export const landingPage = /* @__PURE__ */ createLandingPage(db);
