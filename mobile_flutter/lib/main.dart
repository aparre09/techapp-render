import 'package:flutter/material.dart';

void main() => runApp(const TechApp());

class TechApp extends StatelessWidget {
  const TechApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TechApp',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF155E75),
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
  int selected = 0;
  static const titles = ['Home', 'Reports', 'Workspace'];
  static const sections = [
    ['Overview', 'Warranty', 'Analytics'],
    ['Daily Report', 'Technical Report', 'Weekly Monitoring', 'PMS'],
    ['Issue', 'Checklist', 'Recycle Bin'],
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('TechApp | ${titles[selected]}')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text('v9 development prototype — no live data'),
            const SizedBox(height: 12),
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
        selectedIndex: selected,
        onDestinationSelected: (index) => setState(() => selected = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.description_outlined), label: 'Reports'),
          NavigationDestination(icon: Icon(Icons.workspaces_outline), label: 'Workspace'),
        ],
      ),
    );
  }
}
