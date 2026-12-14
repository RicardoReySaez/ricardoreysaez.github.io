#!/usr/bin/env bash
# Convierte un informe en un aviso (issue) de GitHub:   issue.sh <etiqueta> <título> <informe.md>
#   · informe con texto → abre el aviso o, si ya hay uno abierto, lo actualiza (GitHub te escribe un correo)
#   · el mismo texto que la otra vez → no hace nada, para no repetirse
#   · informe vacío → todo está bien: cierra el aviso que hubiera
#   · sin informe → no se ha podido comprobar: lo deja como está
set -euo pipefail
label=$1; title=$2; file=$3

if [ ! -e "$file" ]; then echo "Sin informe: no se toca nada"; exit 0; fi
open=$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')

if [ ! -s "$file" ]; then
  if [ -n "$open" ]; then gh issue close "$open" --comment "Ya está todo al día."; else echo "Todo al día"; fi
elif [ -z "$open" ]; then
  gh label create "$label" --color 1E5BB8 --description "Avisos automáticos de la web" --force
  gh issue create --title "$title" --label "$label" --assignee "$GITHUB_REPOSITORY_OWNER" --body-file "$file"
elif [ "$(gh issue view "$open" --json body --jq .body | tr -d '\r')" != "$(tr -d '\r' < "$file")" ]; then
  gh issue edit "$open" --body-file "$file"
  gh issue comment "$open" --body "Hay cambios: el aviso de arriba está actualizado."
else
  echo "El aviso #$open ya lo cuenta"
fi
