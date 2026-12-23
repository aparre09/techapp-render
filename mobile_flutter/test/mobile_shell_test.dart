import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:techapp_mobile/main.dart';

Future<void> openDemo(WidgetTester tester) async {
  await tester.pumpWidget(const TechApp());
  await tester.tap(find.text('Demo Account A'));
  await tester.pumpAndSettle();
}

Future<void> choose(
  WidgetTester tester,
  String field,
  String option,
) async {
  await tester.tap(find.text(field));
  await tester.pumpAndSettle();
  await tester.tap(find.text(option).last);
  await tester.pumpAndSettle();
}

Future<void> tab(WidgetTester tester, String label) async {
  await tester.tap(find.descendant(
    of: find.byType(NavigationBar), matching: find.text(label),
  ));
  await tester.pumpAndSettle();
}

Future<void> openReports(WidgetTester tester) async {
  await tab(tester, 'Home');
  final tile = find.byKey(const ValueKey('home-report-Daily Report'));
  await tester.scrollUntilVisible(tile, 150, scrollable: find.byType(Scrollable).first);
  await tester.tap(tile);
  await tester.pumpAndSettle();
}

Future<void> switchSite(WidgetTester tester, String from, String to) async {
  await tab(tester, 'Sites');
  await choose(tester, from, to);
}

void main() {
  testWidgets('welcome banner follows the active demo account', (tester) async {
    await openDemo(tester);
    final banner = find.byKey(const ValueKey('welcome-banner'));
    expect(banner, findsOneWidget);
    expect(find.text('Welcome, Demo Account A'), findsOneWidget);
    expect(find.descendant(of: banner, matching: find.byType(FlutterLogo)), findsOneWidget);
    final decoration = tester.widget<Container>(banner).decoration as BoxDecoration;
    expect(decoration.color, const Color(0xFFE0F7FA));
    await choose(tester, 'Demo Account A', 'Demo Account B');
    expect(find.text('Welcome, Demo Account B'), findsOneWidget);
    expect(find.text('Welcome, Demo Account A'), findsNothing);
    await tester.tap(find.byTooltip('Sign out of demo'));
    await tester.pumpAndSettle();
    expect(banner, findsNothing);
  });

  testWidgets('approved Home header uses Flutter logo and bold title', (tester) async {
    await openDemo(tester);
    final header = find.byType(AppBar);
    expect(find.descendant(of: header, matching: find.byType(FlutterLogo)), findsOneWidget);
    final title = tester.widget<Text>(find.descendant(of: header, matching: find.text('TechApp')));
    expect(title.style?.fontWeight, FontWeight.bold);
    expect(find.byTooltip('Demo notifications'), findsOneWidget);
    expect(find.byTooltip('Demo profile'), findsOneWidget);
  });

  testWidgets('profile and bell show only current demo context', (tester) async {
    await openDemo(tester);
    await tester.tap(find.byTooltip('Demo profile'));
    await tester.pumpAndSettle();
    expect(find.text('Demo Account A\nDemo Site 1'), findsOneWidget);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    await choose(tester, 'Demo Account A', 'Demo Account B');
    await tester.tap(find.byTooltip('Demo profile'));
    await tester.pumpAndSettle();
    expect(find.text('Demo Account B\nDemo Site 1'), findsOneWidget);
    expect(find.text('Demo Account A\nDemo Site 1'), findsNothing);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Demo notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Demo only — no live notifications'), findsOneWidget);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(find.text('TechApp'), findsOneWidget);
    await tester.tap(find.byTooltip('Sign out of demo'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Demo profile'), findsNothing);
    expect(find.byTooltip('Demo notifications'), findsNothing);
  });

  testWidgets('demo bell unread state follows account and site', (tester) async {
    await openDemo(tester);
    final badge = find.byKey(const ValueKey('demo-notification-badge'));
    bool unread() => tester.widget<Badge>(badge).isLabelVisible;
    expect(unread(), isTrue);

    await tester.tap(find.byTooltip('Demo notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Sample new Daily Report'), findsOneWidget);
    expect(find.text('Sample pending Issue'), findsNothing);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(unread(), isFalse);

    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    expect(unread(), isTrue);
    await choose(tester, 'Demo Account A', 'Demo Account B');
    expect(unread(), isFalse);
    await tester.tap(find.byTooltip('Demo notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Sample new Daily Report'), findsNothing);
    expect(find.text('Sample pending Issue'), findsNothing);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    await choose(tester, 'Demo Account B', 'Demo Account A');
    expect(unread(), isFalse);
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    expect(unread(), isTrue);
    await tester.tap(find.byTooltip('Demo notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Sample pending Issue'), findsOneWidget);
    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(unread(), isFalse);

    await tester.tap(find.byTooltip('Sign out of demo'));
    await tester.pumpAndSettle();
    expect(badge, findsNothing);
    await tester.tap(find.text('Demo Account A'));
    await tester.pumpAndSettle();
    expect(unread(), isTrue);
  });

  testWidgets('demo connection indicator never claims online', (tester) async {
    await openDemo(tester);
    expect(find.text('Demo mode — no live connection'), findsOneWidget);
    expect(find.byIcon(Icons.cloud_off_outlined), findsOneWidget);
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    expect(find.text('Demo mode — no live connection'), findsOneWidget);
    await tester.tap(find.byTooltip('Sign out of demo'));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.cloud_off_outlined), findsNothing);
  });

  testWidgets('compact site selector retains scoped selection', (tester) async {
    await openDemo(tester);
    expect(find.byType(DropdownButtonFormField<String>), findsOneWidget);
    await tab(tester, 'Sites');
    final selector = find.byType(DropdownButtonFormField<String>).last;
    final field = tester.widget<DropdownButtonFormField<String>>(selector);
    expect(field.decoration.isDense, isTrue);
    expect(find.descendant(of: selector, matching: find.byIcon(Icons.location_on_outlined)), findsOneWidget);
    await choose(tester, 'Demo Site 1', 'Demo Site 2');
    expect(find.text('Demo Site 2'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('overview cycles and resets on site switch', (tester) async {
    await openDemo(tester);
    expect(find.byKey(const ValueKey('overview-title')), findsNothing);
    await tab(tester, 'Workspace');
    final title = find.byKey(const ValueKey('overview-title'));
    String current() => tester.widget<Text>(title).data!;
    expect(current(), 'Issue');
    final next = find.byTooltip('Next overview');
    await tester.tap(next);
    await tester.pumpAndSettle();
    expect(current(), 'Warranty');
    await tester.tap(next);
    await tester.pumpAndSettle();
    expect(current(), 'Checklist');
    await tester.tap(next);
    await tester.pumpAndSettle();
    expect(current(), 'Issue');
    await tester.tap(find.byTooltip('Previous overview'));
    await tester.pumpAndSettle();
    expect(current(), 'Checklist');
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    await tab(tester, 'Workspace');
    expect(current(), 'Issue');
  });

  testWidgets('home flat report grid opens scoped reports', (tester) async {
    await openDemo(tester);
    final daily = find.byKey(const ValueKey('home-report-Daily Report'));
    await tester.scrollUntilVisible(daily, 150, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    expect(daily, findsOneWidget);
    final grid = find.byKey(const ValueKey('home-report-grid'));
    final technical = find.byKey(const ValueKey('home-report-Technical Report'));
    final weekly = find.byKey(const ValueKey('home-report-Weekly Report'));
    final pms = find.byKey(const ValueKey('home-report-PMS'));
    for (final tile in [daily, technical, weekly, pms]) {
      expect(tile, findsOneWidget);
    }
    expect(tester.getTopLeft(daily).dy, tester.getTopLeft(technical).dy);
    expect(tester.getTopLeft(weekly).dy, tester.getTopLeft(pms).dy);
    expect(tester.getTopLeft(weekly).dy, greaterThan(tester.getTopLeft(daily).dy));
    expect(tester.getTopLeft(technical).dx, greaterThan(tester.getTopLeft(daily).dx));
    expect(find.descendant(of: grid, matching: find.byType(VerticalDivider)), findsNWidgets(2));
    for (final label in ['Daily Report', 'Technical Report', 'Weekly Report', 'PMS']) {
      final icon = tester.widget<Container>(find.byKey(ValueKey('home-icon-$label')));
      expect((icon.decoration as BoxDecoration).color, const Color(0xFFE0F7FA));
    }
    await tester.tap(daily);
    await tester.pumpAndSettle();
    expect(find.text('TechApp | Reports'), findsOneWidget);
    expect(find.byType(EditableText), findsOneWidget);
  });

  testWidgets('approved navigation and shared scoped draft', (tester) async {
    await openDemo(tester);
    final scaffold = tester.widget<Scaffold>(find.byType(Scaffold));
    expect(scaffold.backgroundColor ?? Theme.of(tester.element(find.byType(Scaffold))).scaffoldBackgroundColor, const Color(0xFFFFFFFF));
    final nav = find.byType(NavigationBar);
    final destinations = tester.widget<NavigationBar>(nav).destinations.cast<NavigationDestination>();
    expect(destinations.map((d) => d.label).toList(),
        ['Home', 'Workspace', 'Create', 'Sites', 'Attendance']);
    final createIcon = destinations[2].icon as DecoratedBox;
    expect((createIcon.decoration as BoxDecoration).color, const Color(0xFF2563EB));
    await tab(tester, 'Create');
    await tester.enterText(find.byType(EditableText), 'Scoped draft');
    await openReports(tester);
    expect(tester.widget<EditableText>(find.byType(EditableText)).controller.text, 'Scoped draft');
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('welcome-banner')), findsOneWidget);
    await tab(tester, 'Workspace');
    for (final label in ['Issue', 'Warranty', 'Checklist', 'Recycle Bin']) {
      final entry = find.widgetWithText(ListTile, label);
      await tester.scrollUntilVisible(entry, 120, scrollable: find.byType(Scrollable).first);
      expect(entry, findsOneWidget);
    }
    final analytics = find.widgetWithText(ListTile, 'Analytics overview');
    await tester.scrollUntilVisible(analytics, 150, scrollable: find.byType(Scrollable).first);
    await tester.tap(analytics);
    await tester.pumpAndSettle();
    expect(find.text('Not connected — prototype only'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tab(tester, 'Attendance');
    expect(find.text('Attendance — not connected (prototype only)'), findsOneWidget);
  });

  testWidgets('drafts follow demo account and site and clear on sign-out',
      (tester) async {
    await openDemo(tester);
    await openReports(tester);

    final draft = find.byType(EditableText);
    String draftText() => tester.widget<EditableText>(draft).controller.text;

    await tester.enterText(draft, 'Account A, Site 1');
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    await openReports(tester);
    expect(draftText(), isEmpty);
    await tester.enterText(draft, 'Account A, Site 2');
    await choose(tester, 'Demo Account A', 'Demo Account B');
    expect(draftText(), isEmpty);
    await tab(tester, 'Sites');
    expect(find.text('Demo Site 1'), findsOneWidget);
    await openReports(tester);
    await tester.enterText(draft, 'Account B, Site 1');
    await choose(tester, 'Demo Account B', 'Demo Account A');
    expect(draftText(), 'Account A, Site 1');
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    await openReports(tester);
    expect(draftText(), 'Account A, Site 2');

    await tester.tap(find.byTooltip('Sign out of demo'));
    await tester.pumpAndSettle();
    expect(find.text('Choose a demo account'), findsOneWidget);
    expect(find.text('Reports'), findsNothing);
    await tester.tap(find.text('Demo Account A'));
    await tester.pumpAndSettle();
    expect(find.text('TechApp'), findsOneWidget);
    await openReports(tester);
    expect(draftText(), isEmpty);
    await switchSite(tester, 'Demo Site 1', 'Demo Site 2');
    await openReports(tester);
    expect(draftText(), isEmpty);
  });

  testWidgets('workspace detail returns to workspace', (tester) async {
    await openDemo(tester);
    await tester.tap(find.text('Workspace'));
    await tester.pumpAndSettle();
    final issue = find.widgetWithText(ListTile, 'Issue');
    await tester.scrollUntilVisible(issue, 150, scrollable: find.byType(Scrollable).first);
    await tester.tap(issue);
    await tester.pumpAndSettle();
    expect(find.text('Not connected — prototype only'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.text('TechApp | Workspace'), findsOneWidget);
    expect(find.widgetWithText(ListTile, 'Issue'), findsOneWidget);
  });

  testWidgets('report navigation exposes existing report types', (tester) async {
    await openDemo(tester);
    await openReports(tester);
    for (final title in ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS']) {
      expect(find.text(title), findsOneWidget);
    }
  });
}
