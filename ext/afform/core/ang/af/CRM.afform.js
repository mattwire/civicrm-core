(function (CRM, angular) {

  CRM.afform = CRM.afform || {};

  /**
   * Parse expressions used for conditionals/tokens
   *
   * Expressions should be strings or JSON-encoded arrays
   *
   * They may:
   * - be boolean arrays @see afForm.evaluateBooleanArray
   * - use tokens for referencing form data values @see afForm.replaceTokens
   * - @todo use Symfony Expression Language for bespoke logic
   *
   * Historically they may have been stored as angularjs-ish
   * expressions and/or wrapped in ()
   *
   * @param string expression
   * @returns {Array|string}
   */
  CRM.afform.parseExpression = (expression) => {
    if (expression.startsWith('(') && expression.endsWith(')')) {
      expression = expression.slice(1, -1);
    }
    expression = expression.replace(/&quot;/g, '"').trim();
    try {
      const parsed = JSON.parse(expression);
      if (Array.isArray(parsed)) {
        expression = parsed;
      }
    }
    catch (e) {
      // not JSON array, leave as is
    }
    expression = replaceAngularTerms(expression);
    return expression;
  };

  /**
   * Backwards compatibility for angularjs-ish expressions
   *
   * @see FormDataModel::replaceAngularTerms
   */
  const replaceAngularTerms = (expression) => {
    if (Array.isArray(expression)) {
      return expression.map((item) => replaceAngularTerms(item));
    }
    if (typeof expression === 'string') {
      if (expression.includes('[fields]') || expression.includes('[joins]')) {
        expression = expression
          .replaceAll('[', '.')
          .replaceAll(']', '')
          .replace('.joins.', '.')
          .replace('.fields.', '.');
        expression = `[${expression}]`;
      }
      // extract double-encoded JSON sub-arrays/strings/booleans - but avoid overextracting
      // e.g. '123' =x=> 123
      try {
        const parsed = JSON.parse(expression);
        if (Array.isArray(parsed) || typeof parsed === 'string' || typeof parsed === 'boolean') {
          expression = parsed;
        }
        else {
          // numeric string or similar, leave as is
        }
      }
      catch (e) {
        // not JSON, no worries
      }
    }
    return expression;
  };

  /**
   * Evaluate a parsed boolean-array expression (@see parseExpression)
   *
   * @param {Array} expression
   * @param {Function} getTokenValue - returns the current value of a token such as `[Individual1.0.first_name]`
   * @returns {boolean}
   */
  CRM.afform.evaluateExpression = (expression, getTokenValue) => {
    if (Array.isArray(expression)) {
      return evaluateBooleanExpression(expression, getTokenValue);
    }
    throw new Error('Unsupported expression, expected boolean array');
  };

  // Handle the logic for conditional arrays
  const evaluateBooleanExpression = (conditions, getTokenValue) => {
    if (conditions.every(Array.isArray)) {
      // implicit AND => run as explicit AND
      return evaluateBooleanExpression(['AND', conditions], getTokenValue);
    }
    if (conditions[0] === 'AND') {
      return conditions[1].every((subcondition) => evaluateBooleanExpression(subcondition, getTokenValue));
    }
    if (conditions[0] === 'OR') {
      return conditions[1].some((subcondition) => evaluateBooleanExpression(subcondition, getTokenValue));
    }
    if (conditions[0] === 'NOT') {
      return conditions[1].every((subcondition) => !evaluateBooleanExpression(subcondition, getTokenValue));
    }
    return compareValues(getTokenValue(conditions[0]), conditions[1], conditions[2]);
  };

  /**
   * Clientside implementation of ArrayQueryActionTrait::compareValues
   *
   * @see ArrayQueryActionTrait::compareValues
   * @todo this has stricter type comparison than PHP function - bring into line
   *
   * @param {mixed} value
   * @param {string} op
   * @param {mixed} expected
   * @returns boolean
   */
  const compareValues = (value, op, expected) => {
    switch (op) {
      case '=':
      // Legacy operator, changed to '=', but may still exist on older forms.
      case '==':
        // Case-insensitive string comparisons
        if (typeof value === 'string') {
          value = value.toLowerCase();
        }
        if (typeof expected === 'string') {
          expected = expected.toLowerCase();
        }
        return angular.equals(value, expected);

      case '!=':
        return !compareValues(value, '=', expected);

      case '>':
        return value > expected;

      case '<':
        return value < expected;

      case '>=':
        return value >= expected;

      case '<=':
        return value <= expected;

      case 'IS EMPTY':
        return !value;

      case 'IS NOT EMPTY':
        return !compareValues(value, 'IS EMPTY', expected);

      case 'CONTAINS':
        if (Array.isArray(value)) {
          return value.includes(expected);
        }
        else if (typeof value === 'string' && typeof expected === 'string') {
          return value.toLowerCase().includes(expected.toLowerCase());
        }
        return angular.equals(value, expected);

      case 'NOT CONTAINS':
        return !compareValues(value, 'CONTAINS', expected);

      case 'IN':
        if (Array.isArray(expected)) {
          return expected.includes(value);
        }
        return angular.equals(value, expected);

      case 'NOT IN':
        return !compareValues(value, 'IN', expected);

      case 'BETWEEN':
        if (Array.isArray(expected) && expected.length === 2) {
          return (value >= expected[0] && value <= expected[1]);
        }
        return false;

      case 'NOT BETWEEN':
        return !compareValues(value, 'BETWEEN', expected);

      case 'LIKE':
        if (typeof value === 'string' && typeof expected === 'string') {
          return likeCompare(value, expected);
        }
        return angular.equals(value, expected);

      case 'NOT LIKE':
        return !compareValues(value, 'LIKE', expected);
    }
  };

  const likeCompare = (str, pattern) => {
    // Escape regex special characters in the pattern, except for % and _
    const regexPattern = pattern
      .replace(/([.+?^=!:${}()|\[\]\/\\])/g, "\\$1")
      .replace(/%/g, '.*') // Convert % to .*
      .replace(/_/g, '.'); // Convert _ to .
    const regex = new RegExp(`^${regexPattern}$`, 'i');
    return regex.test(str);
  };

})(CRM, angular);
