-- Se aplican en cada conexión. journal_mode queda guardado en el archivo.
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
