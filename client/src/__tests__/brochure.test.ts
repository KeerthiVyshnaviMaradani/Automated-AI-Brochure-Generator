import { describe, expect, it } from 'vitest';
import { BROCHURE_TEMPLATES } from '../data/templates';

describe('Brochure Templates Catalog', () => {
  it('contains at least 25 distinct design templates', () => {
    expect(BROCHURE_TEMPLATES.length).toBeGreaterThanOrEqual(25);
  });

  it('has unique IDs and unique layoutVariants for every template', () => {
    const ids = new Set(BROCHURE_TEMPLATES.map((t) => t.id));
    const variants = new Set(BROCHURE_TEMPLATES.map((t) => t.layoutVariant));
    expect(ids.size).toBe(BROCHURE_TEMPLATES.length);
    expect(variants.size).toBe(BROCHURE_TEMPLATES.length);
  });

  it('provides complete color and font definitions for each template', () => {
    for (const tpl of BROCHURE_TEMPLATES) {
      expect(tpl.colors.primary).toMatch(/^#/);
      expect(tpl.colors.accent).toMatch(/^#/);
      expect(tpl.colors.background).toMatch(/^#/);
      expect(tpl.fonts.heading.length).toBeGreaterThan(2);
      expect(tpl.fonts.body.length).toBeGreaterThan(2);
    }
  });
});
