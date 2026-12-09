/// Local-only account/site isolation foundation. Not an authentication mechanism.
class AccountScope {
  final String account;
  final String site;
  const AccountScope(this.account, this.site);

  @override
  bool operator ==(Object other) =>
      other is AccountScope && account == other.account && site == other.site;

  @override
  int get hashCode => Object.hash(account, site);
}

/// In-memory prototype store. Never persist tokens or infer authorization here.
/// A lease becomes invalid on every session or site transition, including A-B-A.
class ScopedStore<T> {
  final Map<AccountScope, Map<String, T>> _records = {};
  AccountScope? _scope;
  int _generation = 0;

  void activate(AccountScope scope) {
    if (scope.account.trim().isEmpty || scope.site.trim().isEmpty) {
      throw ArgumentError('Account and site are required');
    }
    _generation++;
    _scope = scope;
  }

  void signOut() {
    _generation++;
    _scope = null;
    _records.clear();
  }

  int lease() {
    if (_scope == null) throw StateError('No active scope');
    return _generation;
  }

  bool put(int lease, String key, T value) {
    final scope = _scope;
    if (scope == null || lease != _generation) return false;
    (_records[scope] ??= {})[key] = value;
    return true;
  }

  T? read(String key) {
    final scope = _scope;
    return scope == null ? null : _records[scope]?[key];
  }
}
