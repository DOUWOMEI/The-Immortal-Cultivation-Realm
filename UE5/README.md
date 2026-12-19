# XiuXian — Unreal Engine 5.9 Production Scaffold

This directory is the UE5 production project for *The Immortal Cultivation Realm*. It is generated from the design archive (`docs/ARCHIVE_UE5.md`) by `tools/build_ue5_scaffold.py`. The generator copies the archive's code and config blocks verbatim, so the scaffold can be regenerated and audited against the source. Do not hand-edit generated files. Change the archive or the generator instead.

## Layout

```
UE5/
├── XiuXian.uproject              Project file: module XiuXian, 10 plugins (GameplayAbilities disabled)
├── Config/                       DefaultEngine (Lumen, Nanite, collision matrix), DefaultGame, DefaultInput, DefaultXiuXian
├── Source/
│   ├── XiuXian.Target.cs         Game target
│   ├── XiuXianEditor.Target.cs   Editor target
│   └── XiuXian/
│       ├── XiuXian.Build.cs      Module dependencies (Appendix B.3)
│       ├── Core/                 Gameplay tags (149 channels), message structs, event bus, game and save subsystems
│       ├── Data/                 Table rows (realms, items, quality grades), save data, shared types
│       ├── Systems/              Karma types, Wuxing library
│       ├── World/                Scene catalog
│       ├── Characters/ Combat/ UI/ AssetPipeline/ Systems/ World/   Layout folders, populated in later milestones
└── Content/XiuXian/              Asset folder tree (Maps, Characters, Art, Audio, Data, UI, VFX, Localization)
```

## Status

| Item | State |
|---|---|
| `.uproject`, `Build.cs`, targets, `Config/*.ini` | Generated from the archive; JSON validated |
| Core subsystems, tags, messages, save data | Generated from the archive |
| Data rows and shared types | Generated from the archive; the dependency closure resolves |
| Header hygiene (UHT `.generated.h` placement, base-class includes) | Checked by script |
| Compiled in Unreal Editor 5.9 | **Not yet.** The build sandbox has no Unreal Engine install, so nothing here has been compiled or run in the editor |
| Characters, Combat, UI, World, AssetPipeline | Pending. Archive sections exist (Appendix C, D, F, H); they are the next milestone |
| `Content/` maps and assets | Folder skeleton only. Created by the Python script in archive §H.7 inside the editor |

## Bootstrap (from Appendix B.1)

1. Install Unreal Engine 5.9, Visual Studio 2022 with the C++ game workload, and Git LFS.
2. Right-click `XiuXian.uproject` and choose **Generate Visual Studio project files**.
3. Build the `XiuXianEditor` target (Development Editor, Win64) and open the project.
4. Confirm `Edit → Plugins` shows Gameplay Message Router, Common UI, StateTree, Python Editor Script Plugin and Editor Scripting Utilities enabled. If Gameplay Message Router is missing, copy it from the Lyra sample (archive Appendix B.2).
5. Run the smoke checklist in archive Appendix B.8 in Play-In-Editor before adding scene content.

## Regenerating

```
python3 tools/build_ue5_scaffold.py
```

The script clears `UE5/Source`, `UE5/Config`, `UE5/Content` and `UE5/XiuXian.uproject`, then rebuilds them from the archive. It does not touch `UE5/Data`, `UE5/Localization`, `UE5/.gitignore` or this README.
