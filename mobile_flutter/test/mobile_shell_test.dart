import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:techapp_mobile/main.dart';

void main() {
  testWidgets('workspace detail returns to workspace', (tester) async {
    await tester.pumpWidget(const TechApp());
    await tester.tap(find.text('Workspace'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Issue'));
    await tester.pumpAndSettle();
    expect(find.text('Not connected — prototype only'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.text('TechApp | Workspace'), findsOneWidget);
    expect(find.text('Issue'), findsOneWidget);
  });

  testWidgets('report navigation exposes existing report types', (tester) async {
    await tester.pumpWidget(const TechApp());
    await tester.tap(find.text('Reports'));
    await tester.pumpAndSettle();
    for (final title in ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS']) {
      expect(find.text(title), findsOneWidget);
    }
  });
}
