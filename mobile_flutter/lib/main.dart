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
        scaffoldBackgroundColor: const Color(0xFFF5F8FC),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFFF5F8FC),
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
  String? _account;
  String _site = 'Demo Site 1';
  int selected = 0;
  static const _accounts = ['Demo Account A', 'Demo Account B'];
  static const _sites = ['Demo Site 1', 'Demo Site 2'];

  void _activate(String account, String site) {
    setState(() {
      _drafts.activate(AccountScope(account, site));
      _account = account;
      _site = site;
    });
  }

  void _signOut() {
    setState(() {
      _drafts.signOut();
      _account = null;
      selected = 0;
    });
  }
  static const titles = ['Home', 'Reports', 'Create', 'Workspace', 'Analytics'];
  static const sections = [
    ['Overview', 'Warranty', 'Analytics'],
    ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS'],
    ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS'],
    ['Issue', 'Checklist', 'Recycle Bin'],
    ['Analytics overview'],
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
    return Scaffold(
      appBar: AppBar(
        title: Text('TechApp | ${titles[selected]}'),
        actions: [
          IconButton(
            tooltip: 'Sign out of demo',
            icon: const Icon(Icons.logout),
            onPressed: _signOut,
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text('v9 development prototype — no live data'),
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
            DropdownButtonFormField<String>(
              key: ValueKey(account),
              initialValue: _site,
              decoration: const InputDecoration(labelText: 'Demo site'),
              items: [
                for (final name in _sites)
                  DropdownMenuItem(value: name, child: Text(name)),
              ],
              onChanged: (name) {
                if (name != null && name != _site) _activate(account, name);
              },
            ),
            if (selected == 1 || selected == 2)
              TextFormField(
                key: ValueKey(scope),
                initialValue: _drafts.read('sample-draft'),
                decoration: const InputDecoration(labelText: 'Sample draft'),
                onChanged: (value) => _drafts.put(lease, 'sample-draft', value),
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
        selectedIndex: selected,
        onDestinationSelected: (index) => setState(() => selected = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.description_outlined), label: 'Reports'),
          NavigationDestination(
            icon: CircleAvatar(
              backgroundColor: Color(0xFF2563EB),
              foregroundColor: Colors.white,
              child: Icon(Icons.add),
            ),
            label: 'Create',
          ),
          NavigationDestination(icon: Icon(Icons.workspaces_outline), label: 'Workspace'),
          NavigationDestination(icon: Icon(Icons.analytics_outlined), label: 'Analytics'),
        ],
      ),
    );
  }
}
