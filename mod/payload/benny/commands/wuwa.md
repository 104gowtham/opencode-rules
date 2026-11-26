#!/usr/bin/env bash
# wuwa command

FILE="/c/Users/Hp/.config/wuwa/characters.txt"
DETAILED="/c/Users/Hp/.config/wuwa/characters_detailed.json"
FIND="/c/Users/Hp/.config/wuwa/find_utils.cjs"

if [ "$1" = "chars" ] || [ "$1" = "list" ] || [ "$1" = "all" ]; then
  tr -d "\r" < "$FILE"
  exit 0
fi

if [ "$1" = "count" ]; then
  tr -d "\r" < "$FILE" | grep -c "."
  exit 0
fi

if [ "$1" = "json" ]; then
  cat "$DETAILED"
  exit 0
fi

if [ "$1" = "find" ]; then
  shift
  if [ "$#" -eq 0 ]; then
    echo "wuwa find <name>"
    exit 1
  fi
  QUERY="$*"
  node "$FIND" "$QUERY"
  exit 0
fi

echo "wuwa <chars|list|count|json|find name>"
exit 0