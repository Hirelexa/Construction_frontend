# Python harness for the live F22 numeric check

`f22_numeric.py` and `f22_reverse.py` drive the real local backend through its HTTP API (no database access) and print the
before-and-after table in `construction_docs/fpna/F22_NUMERIC_ELIMINATION.md`. They import `live.py` (sign-in with token
cache, reads the local credentials file named inside it) and expect the synthetic project ids of the local environment;
adjust the paths at the top of each file before running. Local synthetic backend only.
