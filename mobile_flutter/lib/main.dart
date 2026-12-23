import 'package:flutter/material.dart';

import 'account_scope.dart';

void main() => runApp(const TechApp());

class TechApp extends StatelessWidget {
  const TechApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TechApp',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF2563EB),
        scaffoldBackgroundColor: const Color(0xFFFFFFFF),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFFFFFFFF),
          foregroundColor: Color(0xFF2563EB),
        ),
        useMaterial3: true,
      ),
      home: const MobileShell(),
    );
  }
}

class MobileShell extends StatefulWidget {
  const MobileShell({super.key});

  @override
  State<MobileShell> createState() => _MobileShellState();
}

class _MobileShellState extends State<MobileShell> {
  final _drafts = ScopedStore<String>();
  final _noticeReads = ScopedStore<bool>();
  String? _account;
  String _site = 'Demo Site 1';
  int selected = 0;
  static const _accounts = ['Demo Account A', 'Demo Account B'];
  static const _sites = ['Demo Site 1', 'Demo Site 2'];

  void _activate(String account, String site) {
    setState(() {
      _drafts.activate(AccountScope(account, site));
      _noticeReads.activate(AccountScope(account, site));
      _account = account;
      _site = site;
    });
  }

  void _signOut() {
    setState(() {
      _drafts.signOut();
      _noticeReads.signOut();
      _account = null;
      selected = 0;
    });
  }
  // Reports is a secondary screen opened from Home, not a bottom tab.
  static const _reportsPage = 5;
  static const titles = ['Home', 'Workspace', 'Create', 'Sites', 'Attendance', 'Reports'];
  static const sections = [
    <String>[],
    ['Issue', 'Warranty', 'Checklist', 'Recycle Bin', 'Analytics overview'],
    ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS'],
    <String>[],
    <String>[],
    ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS'],
  ];

  @override
  Widget build(BuildContext context) {
    final account = _account;
    if (account == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('TechApp')),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const Text('Choose a demo account'),
              for (final name in _accounts)
                ListTile(
                  title: Text(name),
                  onTap: () => _activate(name, _sites.first),
                ),
            ],
          ),
        ),
      );
    }

    final scope = AccountScope(account, _site);
    final lease = _drafts.lease();
    // Explicitly synthetic events: never represent live reports or updates.
    final demoNotices = switch ((account, _site)) {
      ('Demo Account A', 'Demo Site 1') => const ['Sample new Daily Report'],
      ('Demo Account A', 'Demo Site 2') => const ['Sample pending Issue'],
      _ => const <String>[],
    };
    final hasUnread = demoNotices.isNotEmpty &&
        _noticeReads.read('bell-read') != true;
    return PopScope(
      canPop: selected != _reportsPage,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && selected == _reportsPage) setState(() => selected = 0);
      },
      child: Scaffold(
        appBar: AppBar(
          leading: selected == _reportsPage
              ? BackButton(onPressed: () => setState(() => selected = 0))
              : null,
          title: selected == 0
              ? const Row(
                  children: [
                    FlutterLogo(size: 28),
                    SizedBox(width: 8),
                    Text('TechApp', style: TextStyle(fontWeight: FontWeight.bold)),
                  ],
                )
              : Text('TechApp | ${titles[selected]}'),
          actions: [
            IconButton(
              tooltip: 'Demo notifications',
              icon: Badge(
                key: const ValueKey('demo-notification-badge'),
                isLabelVisible: hasUnread,
                backgroundColor: Colors.red,
                child: Semantics(
                  label: hasUnread ? 'Unread demo notifications' : 'No unread demo notifications',
                  child: const Icon(Icons.notifications_none),
                ),
              ),
              onPressed: () {
                // Acknowledge only the active demo scope, not report folders.
                setState(() {
                  _noticeReads.put(_noticeReads.lease(), 'bell-read', true);
                });
                showDialog<void>(
                  context: context,
                  builder: (dialogContext) => AlertDialog(
                    title: const Text('Notifications'),
                    content: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Demo only — no live notifications'),
                        for (final notice in demoNotices)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: Text(notice),
                          ),
                      ],
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.of(dialogContext).pop(),
                        child: const Text('Close'),
                      ),
                    ],
                  ),
                );
              },
            ),
            IconButton(
              tooltip: 'Demo profile',
              icon: const Icon(Icons.account_circle_outlined),
              onPressed: () => showDialog<void>(
                context: context,
                builder: (dialogContext) => AlertDialog(
                  title: const Text('Demo profile'),
                  content: Text('$account\n$_site'),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.of(dialogContext).pop(),
                      child: const Text('Close'),
                    ),
                  ],
                ),
              ),
            ),
            IconButton(
              tooltip: 'Sign out of demo',
              icon: const Icon(Icons.logout),
              onPressed: _signOut,
            ),
          ],
        ),
        body: SafeArea(
          child: ListView(
            key: ValueKey(selected),
            padding: const EdgeInsets.all(16),
            children: [
              if (selected == 0) ...[
                Container(
                  key: const ValueKey('welcome-banner'),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE0F7FA),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Welcome, $account',
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                      ),
                      const SizedBox(width: 12),
                      const ExcludeSemantics(child: FlutterLogo(size: 56)),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              const Row(
                children: [
                  Icon(Icons.cloud_off_outlined, size: 18, color: Color(0xFF64748B)),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text('Demo mode — no live connection'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: account,
                decoration: const InputDecoration(labelText: 'Demo account'),
                items: [
                  for (final name in _accounts)
                    DropdownMenuItem(value: name, child: Text(name)),
                ],
                onChanged: (name) {
                  if (name != null && name != account) {
                    _activate(name, _sites.first);
                  }
                },
              ),
              if (selected == 3)
                DropdownButtonFormField<String>(
                  key: ValueKey(account),
                  initialValue: _site,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'Demo site',
                    prefixIcon: Icon(Icons.location_on_outlined),
                    isDense: true,
                    contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    border: OutlineInputBorder(),
                  ),
                  items: [
                    for (final name in _sites)
                      DropdownMenuItem(value: name, child: Text(name)),
                  ],
                  onChanged: (name) {
                    if (name != null && name != _site) _activate(account, name);
                  },
                ),
              if (selected == _reportsPage || selected == 2)
                TextFormField(
                  key: ValueKey(scope),
                  initialValue: _drafts.read('sample-draft'),
                  decoration: const InputDecoration(labelText: 'Sample draft'),
                  onChanged: (value) => _drafts.put(lease, 'sample-draft', value),
                ),
              if (selected == 1) ...[
                const SizedBox(height: 16),
                Text('Overview', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                _OverviewSlides(key: ValueKey(scope)),
              ],
              if (selected == 0) ...[
                const SizedBox(height: 16),
                Text('Reports', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                _HomeReportGrid(onTap: () => setState(() => selected = _reportsPage)),
              ],
              if (selected == 4)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 16),
                  child: Text('Attendance — not connected (prototype only)'),
                ),
              for (final name in sections[selected])
                Card(
                  child: ListTile(
                    title: Text(name),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => Scaffold(
                          appBar: AppBar(title: Text(name)),
                          body: const Center(
                            child: Text('Not connected — prototype only'),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
        bottomNavigationBar: NavigationBar(
          backgroundColor: Colors.white,
          selectedIndex: selected == _reportsPage ? 0 : selected,
          onDestinationSelected: (index) => setState(() => selected = index),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
            NavigationDestination(icon: Icon(Icons.workspaces_outline), label: 'Workspace'),
            NavigationDestination(
              icon: DecoratedBox(
                decoration: BoxDecoration(
                  color: Color(0xFF2563EB),
                  borderRadius: BorderRadius.all(Radius.circular(14)),
                ),
                child: Padding(
                  padding: EdgeInsets.all(8),
                  child: Icon(Icons.add, color: Colors.white),
                ),
              ),
              label: 'Create',
            ),
            NavigationDestination(icon: Icon(Icons.location_on_outlined), label: 'Sites'),
            NavigationDestination(icon: Icon(Icons.access_time), label: 'Attendance'),
          ],
        ),
      ),
    );
  }
}

class _OverviewSlides extends StatefulWidget {
  const _OverviewSlides({super.key});

  @override
  State<_OverviewSlides> createState() => _OverviewSlidesState();
}

class _OverviewSlidesState extends State<_OverviewSlides> {
  int _index = 0;
  static const _slides = [
    ('Issue', Icons.report_problem_outlined),
    ('Warranty', Icons.verified_user_outlined),
    ('Checklist', Icons.checklist),
  ];

  @override
  Widget build(BuildContext context) {
    final slide = _slides[_index];
    return Card(
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            IconButton(
              tooltip: 'Previous overview',
              onPressed: () => setState(() => _index = (_index + 2) % 3),
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Column(
                children: [
                  Icon(slide.$2, color: const Color(0xFF2563EB)),
                  Text(slide.$1, key: const ValueKey('overview-title')),
                  const Text('Demo only — no live counts'),
                  Text('${_index + 1} / 3'),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Next overview',
              onPressed: () => setState(() => _index = (_index + 1) % 3),
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeReportGrid extends StatelessWidget {
  const _HomeReportGrid({required this.onTap});
  final VoidCallback onTap;

  static const _reports = [
    ('Daily Report', Icons.today_outlined),
    ('Technical Report', Icons.build_outlined),
    ('Weekly Report', Icons.calendar_view_week_outlined),
    ('PMS', Icons.fact_check_outlined),
  ];

  Widget _tile(int index) {
    final report = _reports[index];
    return Expanded(
      child: InkWell(
        key: ValueKey('home-report-${report.$1}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
          child: Column(
            children: [
              Container(
                key: ValueKey('home-icon-${report.$1}'),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFE0F7FA),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(report.$2, color: const Color(0xFF2563EB)),
              ),
              const SizedBox(height: 8),
              Text(report.$1,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Color(0xFF1E293B)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _row(int index) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _tile(index),
        const VerticalDivider(width: 1, thickness: 1, color: Color(0xFFE2E8F0)),
        _tile(index + 1),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    child: Column(
      key: const ValueKey('home-report-grid'),
      children: [
        _row(0),
        const Divider(height: 1, thickness: 1, color: Color(0xFFE2E8F0)),
        _row(2),
      ],
    ),
  );
}
