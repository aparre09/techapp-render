import 'package:flutter_test/flutter_test.dart';
import 'package:techapp_mobile/account_scope.dart';

void main() {
  const a = AccountScope('mock-a', 'site-1');
  const b = AccountScope('mock-b', 'site-1');
  const c = AccountScope('mock-a', 'site-2');

  test('isolates account and site even with identical record IDs', () {
    final store = ScopedStore<String>();
    store.activate(a);
    expect(store.put(store.lease(), 'report', 'A'), isTrue);
    store.activate(b);
    expect(store.read('report'), isNull);
    store.put(store.lease(), 'report', 'B');
    store.activate(c);
    expect(store.read('report'), isNull);
    store.activate(a);
    expect(store.read('report'), 'A');
  });

  test('rejects stale asynchronous writes after A-B-A transition', () {
    final store = ScopedStore<String>();
    store.activate(a);
    final stale = store.lease();
    store.activate(b);
    store.activate(a);
    expect(store.put(stale, 'report', 'stale'), isFalse);
    expect(store.read('report'), isNull);
  });

  test('sign out clears data and invalidates leases', () {
    final store = ScopedStore<String>();
    store.activate(a);
    final stale = store.lease();
    store.put(stale, 'report', 'A');
    store.signOut();
    expect(store.read('report'), isNull);
    expect(store.put(stale, 'report', 'stale'), isFalse);
    expect(store.lease, throwsStateError);
    store.activate(a);
    expect(store.read('report'), isNull);
  });

  test('rejects empty scopes', () {
    final store = ScopedStore<String>();
    expect(() => store.activate(const AccountScope('', 'site')), throwsArgumentError);
  });
}
