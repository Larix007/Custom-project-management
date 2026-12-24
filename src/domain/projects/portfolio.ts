// The portfolio: the list of the projects of the workspace. Pure: which
// columns the pack gives it, which projects a user marked, and what a
// project created "from a model" needs the workspace to offer.
import type { Rec } from '../model/records';
import type { ViewColumn, ViewDef } from '../model/schema';
import type { Favourite } from '../personal';

/** The feature of a pack that says how its portfolio reads: `features.portfolio`. */
export const PORTFOLIO_FEATURE = 'portfolio';

export interface PortfolioOptions {
  /** The command that creates a project from a model, when a feature of the workspace offers one. */
  templateCommand: string;
  /** The page where the models are kept, offered when no command creates from a model. */
  templatePage?: string;
}

export const DEFAULT_TEMPLATE_COMMAND = 'project.fromTemplate';

export function readPortfolioOptions(raw: unknown): PortfolioOptions {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
  return { templateCommand: text(given.templateCommand) ?? DEFAULT_TEMPLATE_COMMAND, templatePage: text(given.templatePage) };
}

/**
 * The view of the pack that lists the projects themselves: scope "workspace", on the project
 * entity. Its columns are those of the portfolio; without one, every field of the entity is offered.
 */
export function portfolioView(views: readonly ViewDef[], projectEntity: string): ViewDef | undefined {
  return views
    .filter((view) => view.scope === 'workspace' && view.entity === projectEntity && view.kind === 'grid')
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
}

export const portfolioColumns = (views: readonly ViewDef[], projectEntity: string): readonly ViewColumn[] | undefined =>
  portfolioView(views, projectEntity)?.columns;

/** The ids of the projects a user marked as favourites. */
export function favouriteIds(favourites: readonly Favourite[], projectEntity: string): Set<string> {
  return new Set(favourites.filter((favourite) => favourite.entity === projectEntity).map((favourite) => favourite.id));
}

/** How many of the projects shown are favourites: the count on the filter. */
export function favouriteCount(projects: readonly Rec[], ids: ReadonlySet<string>): number {
  return projects.reduce((count, project) => count + (ids.has(project.id) ? 1 : 0), 0);
}
