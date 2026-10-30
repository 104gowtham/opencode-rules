# Web App Project SOP (follow for EVERY web app idea, once user confirms it)
When the user gives an idea and confirms it, do this exact flow, then let them think while you work:
1. Create local folder on Desktop with the idea name (e.g. `C:\Users\Hp\Desktop\<idea-name>`)
2. Scaffold fresh template site (`npm create vite@latest <name> -- --template react-ts`)
3. `npm install` to lock dependencies
4. Create a project-level `AGENTS.md` for that project (vision, stack, conventions, current status, next steps)
5. `git init -b main`, commit, create new GitHub repo (`gh repo create <name> --private --source . --remote origin --push` â€” user's account: `lucifer098123-beep`)
6. Confirm local â†” remote autopush works (`git push` from local goes to the GitHub repo)
The user confirms the idea, you handle the whole scaffolding chain; meanwhile they think ahead. Last performed: potatohub (2026-08-09). The local repo lives on the Desktop, NOT in the git/ or Gowtham/ folder.

