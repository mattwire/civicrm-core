'use strict';

// Conditional rules (af-if etc.) on search-type forms, which have no <af-form>:
// the search fieldset resolves `[DisplayName.0.field]` tokens against its own filter values.
describe('afform conditions on search fieldsets', function() {

  beforeEach(function() {
    module('af');
  });

  describe('CRM.afform.evaluateExpression', function() {
    const values = {'[Person.0.first_name]': 'Jo', '[Person.0.age]': 30};
    const getTokenValue = (token) => values[token] ?? '';

    it('evaluates clauses with the given token resolver', function() {
      expect(CRM.afform.evaluateExpression([['[Person.0.first_name]', '=', 'jo']], getTokenValue)).toBe(true);
      expect(CRM.afform.evaluateExpression([['[Person.0.first_name]', 'IS EMPTY']], getTokenValue)).toBe(false);
      expect(CRM.afform.evaluateExpression(['OR', [['[Person.0.age]', '<', 18], ['[Person.0.age]', '>', 21]]], getTokenValue)).toBe(true);
      expect(CRM.afform.evaluateExpression(['NOT', [['[Person.0.age]', 'BETWEEN', [18, 65]]]], getTokenValue)).toBe(false);
    });

    it('rejects a non-array expression', function() {
      expect(() => CRM.afform.evaluateExpression('1 == 1', getTokenValue)).toThrowError(/Unsupported expression/);
    });
  });

  describe('afFieldset.evaluateExpression', function() {
    let ctrl;

    beforeEach(inject(function($controller, $rootScope, afFieldsetDirective) {
      ctrl = $controller(afFieldsetDirective[0].controller, {
        $scope: $rootScope.$new(),
        $element: angular.element('<div></div>'),
        crmApi4: angular.noop
      });
      ctrl.searchName = 'Members';
      ctrl.displayName = 'Members_Table';
    }));

    it('resolves its own display tokens from its filter values', function() {
      ctrl.getFieldData().last_name = 'Smith';
      ctrl.getFieldData()['Contact_Membership_contact_id_01.status_id'] = 2;

      expect(ctrl.getTokenValue('[Members_Table.0.last_name]')).toBe('Smith');
      expect(ctrl.getTokenValue('[Members_Table.0.Contact_Membership_contact_id_01.status_id]')).toBe(2);
      expect(ctrl.getTokenValue('[Members_Table.0.first_name]')).toBe('');
      expect(ctrl.evaluateExpression([['[Members_Table.0.last_name]', 'IS NOT EMPTY']])).toBe(true);
    });

    it('uses the search name for a default display', function() {
      ctrl.displayName = undefined;
      ctrl.getFieldData().last_name = 'Smith';

      expect(ctrl.getTokenValue('[Members.0.last_name]')).toBe('Smith');
    });

    it('passes other tokens to the form', function() {
      ctrl.afFormCtrl = {getTokenValue: (token) => token === '[Individual1.0.first_name]' ? 'Jo' : ''};
      ctrl.getFieldData().last_name = 'Smith';

      expect(ctrl.getTokenValue('[Individual1.0.first_name]')).toBe('Jo');
      expect(ctrl.getTokenValue('[Members_Table.0.last_name]')).toBe('Smith');
    });

    it('has no value for other tokens without a form', function() {
      expect(ctrl.getTokenValue('[Individual1.0.first_name]')).toBe('');
    });
  });

  describe('af-if inside a search fieldset', function() {
    let $compile, $rootScope;

    beforeEach(function() {
      module(($provide) => {
        $provide.value('crmApi4', angular.noop);
      });
      inject(function(_$compile_, _$rootScope_) {
        $compile = _$compile_;
        $rootScope = _$rootScope_;
      });
    });

    it('shows a display hidden by its own af-if once the filter has a value', function() {
      const condition = JSON.stringify([['[Members_Table.0.last_name]', 'IS NOT EMPTY']]).replace(/"/g, '&quot;');
      const element = $compile(
        '<div af-fieldset="">' +
        `<div class="results" search-name="Members" display-name="Members_Table" af-if="${condition}"></div>` +
        '</div>'
      )($rootScope.$new());
      const fieldset = element.controller('afFieldset');
      $rootScope.$digest();

      expect(element.find('.results').length).toBe(0);
      expect(fieldset.getName()).toBe('Members.Members_Table');

      fieldset.getFieldData().last_name = 'Smith';
      $rootScope.$digest();
      expect(element.find('.results').length).toBe(1);

      fieldset.getFieldData().last_name = '';
      $rootScope.$digest();
      expect(element.find('.results').length).toBe(0);
    });
  });

});
