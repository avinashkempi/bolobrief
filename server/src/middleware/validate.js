/**
 * Lightweight request-body validation helpers.
 */

/**
 * Returns Express middleware that validates req.body against a map of field → rule.
 *
 * Rules object shape: { fieldName: { required?: boolean, type?: string, oneOf?: string[] } }
 */
export function validateBody(rules) {
  return (req, res, next) => {
    const errors = [];

    for (const [field, rule] of Object.entries(rules)) {
      const value = req.body[field];

      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push(`${field} is required`);
        continue;
      }

      if (value !== undefined && value !== null) {
        if (rule.type && typeof value !== rule.type) {
          errors.push(`${field} must be of type ${rule.type}`);
        }
        if (rule.oneOf && !rule.oneOf.includes(value)) {
          errors.push(`${field} must be one of: ${rule.oneOf.join(', ')}`);
        }
      }
    }

    if (errors.length) {
      return res.status(400).json({
        error: { message: 'Validation error', code: 'VALIDATION_ERROR', details: errors },
      });
    }

    next();
  };
}

/**
 * Ensures a URL param is present (non-empty string).
 */
export function requireParam(...params) {
  return (req, res, next) => {
    for (const p of params) {
      if (!req.params[p]) {
        return res.status(400).json({
          error: { message: `Missing path parameter: ${p}`, code: 'MISSING_PARAM' },
        });
      }
    }
    next();
  };
}
