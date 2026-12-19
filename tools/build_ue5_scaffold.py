#!/usr/bin/env python3
"""Generate the UE5 production scaffold under UE5/ from docs/ARCHIVE_UE5.md.

Every code block is extracted verbatim from the archive by the line number of
its opening fence, so the scaffold can be regenerated and audited against the
source. Only two things are edited on the way out:

  * Chinese comments are translated to English (development files are English).
  * Chinese string literals that are game data (element names, for example)
    are left untouched, because they are player-facing text.

Run from the repository root:  python3 tools/build_ue5_scaffold.py
"""
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ARCHIVE = os.path.join(ROOT, 'docs', 'ARCHIVE_UE5.md')
OUT = os.path.join(ROOT, 'UE5')

with open(ARCHIVE, encoding='utf8') as f:
    LINES = f.read().split('\n')


def block(open_line):
    """Return the body of the fenced block whose opening fence is at open_line (1-based)."""
    i = open_line  # 0-based index of the line after the opening fence
    assert LINES[open_line - 1].startswith('```'), f'line {open_line} is not a fence'
    body = []
    while not LINES[i].startswith('```'):
        body.append(LINES[i])
        i += 1
    return body


# Chinese comments -> English. Only comments are rewritten; string literals are data.
COMMENT_TRANSLATIONS = {
    '// 灭门 / 吞并 / 瓜分 / 受降': '// e.g. annihilation / absorption / partition / surrender',
    '// 功德': '// merit',
    '// 罪孽': '// sin',
    '// 战力': '// combat power',
    '// "炼气期 · 第 3 层 · 02:15:40" (built from String Table)': '// e.g. "Qi Refining · Layer 3 · 02:15:40" (built from String Table)',
    '/* + WBP_HUD toast「无法进入该区域」 */': '/* + WBP_HUD toast: cannot enter this area */',
    '// 雷劫 / 心魔劫 / 业火劫 ...': '// e.g. thunder / heart-demon / karmic-fire tribulation',
    '// 正道 / 邪道 / 鬼道 / 妖族 ...': '// e.g. righteous / demonic / ghost / beast-kin',
    '// 民怨': '// public resentment',
    '// 镇压值': '// suppression value',
    'Shuangwen Xiuxian (爽文修仙) — UE5.9 3D cultivation action RPG': 'Shuangwen Xiuxian (power-fantasy cultivation) — UE5.9 3D cultivation action RPG',
    '{ 金:5, 木:5, 水:8, ... } 0-10': '{ Metal:5, Wood:5, Water:8, ... } 0-10',
}


def translate(lines):
    out = []
    for line in lines:
        for zh, en in COMMENT_TRANSLATIONS.items():
            if zh in line:
                line = line.replace(zh, en)
        out.append(line)
    return out


# Include lists for archive blocks that omit their includes. Paths are module-relative
# (UE adds the module source root to the include path). UHT's generated header goes last.
PREAMBLE = {
    'Core/XiuXianAudioManagerSubsystem.h': ['Subsystems/GameInstanceSubsystem.h'],
    'Core/XiuXianEventBusSubsystem.h': ['Subsystems/WorldSubsystem.h', 'GameplayTagContainer.h',
                                         'GameplayMessageSubsystem.h', 'Core/XiuXianMessages.h'],
    'Core/XiuXianProjectSettings.h': ['Engine/DeveloperSettings.h'],
    'Core/XiuXianGameManagerSubsystem.h': ['Subsystems/GameInstanceSubsystem.h', 'Engine/LevelStreaming.h',
                                            'Containers/Ticker.h', 'Engine/DataAsset.h',
                                            'Data/XiuXianPlayerSaveData.h', 'World/XiuXianSceneCatalog.h'],
    'Data/XiuXianItemRow.h': ['Engine/DataTable.h'],
    'Data/XiuXianQualityFields.h': [],
    'Data/XiuXianStorageBagRow.h': ['Engine/DataTable.h'],
    'Data/XiuXianTerritoryState.h': ['Subsystems/WorldSubsystem.h'],
    'Systems/XiuXianWuxingLibrary.h': ['Kismet/BlueprintFunctionLibrary.h'],
    'Data/XiuXianQualityGradeRow.h': ['Engine/DataTable.h', 'Kismet/BlueprintFunctionLibrary.h'],
    'Data/XiuXianRealmRow.h': ['Engine/DataTable.h'],
    'Systems/XiuXianKarmaTypes.h': ['Subsystems/GameInstanceSubsystem.h'],
    'World/XiuXianSceneCatalog.h': ['Engine/DataAsset.h', 'Engine/World.h'],
}
UHT_MACRO = re.compile(r'^(UCLASS|USTRUCT|UENUM|UINTERFACE)\b', re.M)


EXTRA_INCLUDES = {
    # SaveGame needs the player record and the karma event type it embeds.
    'Core/XiuXianSaveGame.h': ['Data/XiuXianPlayerSaveData.h', 'Systems/XiuXianKarmaTypes.h'],
}


def add_missing_includes(rel, lines):
    wanted = PREAMBLE.get(rel, [])
    text = '\n'.join(lines)
    missing = [i for i in wanted if '"%s"' % i not in text]
    if not missing:
        return lines
    at = max((i for i, l in enumerate(lines) if l.startswith('#include') and '.generated.h' not in l), default=None)
    if at is None:
        at = max((i for i, l in enumerate(lines) if l.startswith('#pragma once')), default=-1)
    return lines[:at + 1] + ['#include "%s"' % i for i in missing] + lines[at + 1:]


def with_preamble(rel, lines):
    """Make a generated header self-contained: base includes, extra includes, and
    the UHT .generated.h include as the last include."""
    if not rel.endswith('.h'):
        return lines
    lines = add_missing_includes(rel, lines)
    if rel in EXTRA_INCLUDES:
        extra = ['#include "%s"' % i for i in EXTRA_INCLUDES[rel] if '"%s"' % i not in '\n'.join(lines)]
        at = max((i for i, l in enumerate(lines) if l.startswith('#include') and '.generated.h' not in l), default=-1)
        lines = lines[:at + 1] + extra + lines[at + 1:]
    text = '\n'.join(lines)
    if not any(l.startswith('#pragma once') for l in lines):
        lines = ['#pragma once', ''] + lines
    if not re.search(r'^#include "CoreMinimal.h"', '\n'.join(lines), re.M):
        at = max((i for i, l in enumerate(lines) if l.startswith('#pragma once')), default=0)
        lines = lines[:at + 1] + ['#include "CoreMinimal.h"'] + lines[at + 1:]
    text = '\n'.join(lines)
    gen = '#include "%s.generated.h"' % os.path.basename(rel)[:-2]
    if UHT_MACRO.search(text) and gen not in lines:
        at = max((i for i, l in enumerate(lines) if l.startswith('#include')), default=-1)
        lines = lines[:at + 1] + [gen] + lines[at + 1:]
    return lines


def write(rel, lines):
    path = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    key = rel.replace('Source/XiuXian/', '', 1)  # preamble keys are module-relative
    lines = with_preamble(key, lines)
    text = '\n'.join(translate(lines)).rstrip() + '\n'
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write(text)
    print('wrote', os.path.relpath(path, ROOT))


def strip_first_comment(lines):
    """Drop the '// Source/...' path marker line; the file path already says it."""
    if lines and lines[0].startswith('// Source/'):
        return lines[1:]
    return lines


# ---------------------------------------------------------------- clean and project root
# Everything below is generated, so remove the previous output first. Otherwise stale
# files would survive, and the dependency pass would skip headers that already exist.
import shutil
for owned in ['Source', 'Config', 'XiuXian.uproject', 'Content']:
    target = os.path.join(OUT, owned)
    if os.path.isdir(target):
        shutil.rmtree(target)
    elif os.path.exists(target):
        os.remove(target)

write('XiuXian.uproject', block(12146))

ini_engine = block(12185) + [''] + block(12245)
write('Config/DefaultEngine.ini', ini_engine)
write('Config/DefaultGame.ini', block(12294))
write('Config/DefaultInput.ini', block(12318))
write('Config/DefaultXiuXian.ini', block(12330))

# ---------------------------------------------------------------- Source root
target = block(12112)
split = next(i for i, l in enumerate(target) if 'XiuXianEditor.Target.cs' in l)
write('Source/XiuXian.Target.cs', target[:split])
write('Source/XiuXianEditor.Target.cs', target[split:])

write('Source/XiuXian/XiuXian.Build.cs', block(12056))

write('Source/XiuXian/XiuXian.h', [
    '// Copyright (c) The Immortal Cultivation Realm contributors. All rights reserved.',
    '',
    '#pragma once',
    '',
    '#include "CoreMinimal.h"',
    '#include "Modules/ModuleManager.h"',
    '',
    'DECLARE_LOG_CATEGORY_EXTERN(LogXiuXian, Log, All);',
])
write('Source/XiuXian/XiuXian.cpp', [
    '// Copyright (c) The Immortal Cultivation Realm contributors. All rights reserved.',
    '',
    '#include "XiuXian.h"',
    '#include "Modules/ModuleManager.h"',
    '',
    'DEFINE_LOG_CATEGORY(LogXiuXian);',
    '',
    'IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, XiuXian, "XiuXian");',
])

# ---------------------------------------------------------------- Core
write('Source/XiuXian/Core/XiuXianGameplayTags.h', block(11060))
write('Source/XiuXian/Core/XiuXianGameplayTags.cpp', block(11318))
write('Source/XiuXian/Core/XiuXianMessages.h', block(11583))
write('Source/XiuXian/Core/XiuXianEventBusSubsystem.h', block(215))
write('Source/XiuXian/Core/XiuXianProjectSettings.h', block(12344))
write('Source/XiuXian/Core/XiuXianGameManagerSubsystem.cpp',
      ['#include "XiuXianGameManagerSubsystem.h"', '#include "Engine/LevelStreamingDynamic.h"',
       '#include "Kismet/GameplayStatics.h"', ''] + block(13802))

# GameManager header: base class block, with the "additions" private section merged in.
gm_base = block(266)
gm_add = block(13768)
cut = gm_base.index('private:')
# The additions re-declare ChangeScene, which the base already declares publicly; keep one.
gm_add = [l for l in gm_add[1:] if 'void ChangeScene(FName SceneId);' not in l]
gm_header = gm_base[:cut] + gm_add + ['};']
write('Source/XiuXian/Core/XiuXianGameManagerSubsystem.h', gm_header)

# SaveManager header: keep only the subsystem class; UXiuXianSaveGame lives in its own header.
sm = block(289)
uclass_idx = [i for i, l in enumerate(sm) if l.startswith('UCLASS()')]
sm = sm[:uclass_idx[1]]  # keep the first class only
sm_cut = sm.index('};') + 1
sm_head = sm[:sm_cut]
# Listener handles and lifecycle overrides used by SaveManager.cpp (archive block 11027).
close_idx = len(sm_head) - 1
sm_head = sm_head[:close_idx] + [
    'private:',
    '    FGameplayMessageListenerHandle LevelUpHandle;',
    '    FGameplayMessageListenerHandle RealmHandle;',
    '',
    '    void OnPlayerLevelUp(FGameplayTag Channel, const FPlayerLevelUpMessage& Payload);',
    '    void OnRealmBroken(FGameplayTag Channel, const FRealmBrokenMessage& Payload);',
    '};',
]
sm_head = [l.replace('public:', 'public:\n    virtual void Initialize(FSubsystemCollectionBase& Collection) override;\n    virtual void Deinitialize() override;', 1) if l.strip() == 'public:' else l for l in sm_head]
sm_head = ['#pragma once', '', '#include "CoreMinimal.h"', '#include "Subsystems/GameInstanceSubsystem.h"',
           '#include "GameplayTagContainer.h"', '#include "GameplayMessageSubsystem.h"',
           '#include "Kismet/GameplayStatics.h"', '#include "XiuXianMessages.h"',
           '#include "XiuXianSaveGame.h"', '#include "XiuXianSaveManagerSubsystem.generated.h"', ''] + \
          [l for l in sm_head if not l.startswith('// Source/')]
write('Source/XiuXian/Core/XiuXianSaveManagerSubsystem.h', sm_head)
# SaveManager.cpp: lifecycle (Initialize/Deinitialize, message listeners) + save/load bodies.
SAVE_LISTENERS = [
    '',
    '// Level-up and realm breakthrough are auto-save triggers (Appendix F, auto-save rules).',
    'void UXiuXianSaveManagerSubsystem::OnPlayerLevelUp(FGameplayTag Channel, const FPlayerLevelUpMessage& Payload)',
    '{',
    '    const UXiuXianProjectSettings* Settings = GetDefault<UXiuXianProjectSettings>();',
    '    if (Settings->bAllowAutoSave) { SaveGameToSlot(Settings->AutoSaveSlot); }',
    '}',
    '',
    'void UXiuXianSaveManagerSubsystem::OnRealmBroken(FGameplayTag Channel, const FRealmBrokenMessage& Payload)',
    '{',
    '    const UXiuXianProjectSettings* Settings = GetDefault<UXiuXianProjectSettings>();',
    '    if (Settings->bAllowAutoSave) { SaveGameToSlot(Settings->AutoSaveSlot); }',
    '}',
]
write('Source/XiuXian/Core/XiuXianSaveManagerSubsystem.cpp',
      ['#include "XiuXianSaveManagerSubsystem.h"', '#include "XiuXianGameManagerSubsystem.h"',
       '#include "Core/XiuXianProjectSettings.h"', '#include "GameplayMessageSubsystem.h"',
       '#include "Kismet/GameplayStatics.h"', ''] + block(11027) + [''] + block(802) + SAVE_LISTENERS)

write('Source/XiuXian/Core/XiuXianAudioManagerSubsystem.h', block(14285))

# ---------------------------------------------------------------- Data
write('Source/XiuXian/Data/XiuXianPlayerSaveData.h', block(13533))
write('Source/XiuXian/Data/XiuXianRealmRow.h', block(1711))
write('Source/XiuXian/Data/XiuXianItemRow.h', block(1020))
write('Source/XiuXian/Data/XiuXianQualityGradeRow.h', block(2339))
write('Source/XiuXian/Data/XiuXianQualityFields.h', block(2367))
write('Source/XiuXian/Data/XiuXianTypes.h', block(13947) + [''] + block(14193))
write('Source/XiuXian/Core/XiuXianSaveGame.h', block(13613))
write('Source/XiuXian/World/XiuXianSceneCatalog.h', block(13733))
write('Source/XiuXian/Systems/XiuXianKarmaTypes.h', block(2548))

# ---------------------------------------------------------------- Empty layout folders
for rel in ['Characters', 'Systems', 'World', 'Combat', 'UI', 'AssetPipeline', 'Data', 'Core']:
    keep = os.path.join(OUT, 'Source', 'XiuXian', rel, '.gitkeep')
    os.makedirs(os.path.dirname(keep), exist_ok=True)
    open(keep, 'a').close()

for rel in ['Content/XiuXian/Maps/Main', 'Content/XiuXian/Maps/Scenes', 'Content/XiuXian/Characters/Player',
            'Content/XiuXian/Characters/NPC', 'Content/XiuXian/Characters/Monster', 'Content/XiuXian/Art',
            'Content/XiuXian/Audio', 'Content/XiuXian/Data', 'Content/XiuXian/UI', 'Content/XiuXian/VFX/Niagara',
            'Content/XiuXian/Localization']:
    keep = os.path.join(OUT, rel, '.gitkeep')
    os.makedirs(os.path.dirname(keep), exist_ok=True)
    open(keep, 'a').close()


# ---------------------------------------------------------------- dependency closure
# Pull in any header that a generated file includes but that is not yet written, using
# the archive block whose path marker matches. The LAST matching block wins, because the
# archive lists later blocks as extensions of earlier ones (for example SpiritRoot).
def _index_archive_headers():
    """Map module-relative header path -> 0-based line index of its path marker.

    Markers sit either at the start of a fenced block or inside one (the archive
    often packs several headers into one block). The last marker wins, because later
    entries extend earlier ones.
    """
    index = {}
    for j, line in enumerate(LINES):
        m = re.match(r'^// Source/XiuXian/(\S+?\.h)\b', line)
        if m:
            index[m.group(1)] = j
    return index


def _snippet(j):
    """Lines from a path marker up to the next marker or closing fence (exclusive)."""
    out = []
    for k in range(j, len(LINES)):
        if k > j and (LINES[k].startswith('// Source/') or LINES[k].startswith('```')):
            break
        out.append(LINES[k])
    while out and out[-1].strip() == '':
        out.pop()
    return out


def _resolve_closure():
    index = _index_archive_headers()
    headers = {}
    for dirpath, _, names in os.walk(os.path.join(OUT, 'Source', 'XiuXian')):
        for n in names:
            if n.endswith('.h'):
                rel = os.path.relpath(os.path.join(dirpath, n), os.path.join(OUT, 'Source', 'XiuXian'))
                headers[rel.replace(os.sep, '/')] = os.path.join(dirpath, n)
    by_name = {}
    for rel in list(index) + list(headers):
        by_name.setdefault(rel.split('/')[-1], []).append(rel)
    queue = list(headers.keys())
    while queue:
        rel = queue.pop()
        with open(headers[rel], encoding='utf8') as f:
            text = f.read()
        for inc in re.findall(r'^#include "([^"]+)"', text, re.M):
            if inc.endswith('.generated.h') or inc.startswith(('CoreMinimal', 'Engine/', 'Kismet/', 'Subsystems/',
                                                              'Containers/', 'GameFramework/', 'Modules/',
                                                              'GameplayTag', 'GameplayMessage', 'Components/')):
                continue
            name = inc.split('/')[-1]
            candidates = by_name.get(name, [])
            if not candidates:
                continue
            target = inc if inc in headers or inc in index else None
            if target is None:
                # Prefer the candidate whose folder matches the include's folder.
                target = next((c for c in candidates if c.endswith('/' + inc) or c == inc), candidates[-1])
            if target in headers:
                continue
            if target in index:
                lines = _snippet(index[target])
                write('Source/XiuXian/' + target, lines)
                headers[target] = os.path.join(OUT, 'Source', 'XiuXian', target)
                queue.append(target)


def _rewrite_bare_includes():
    """Turn bare cross-folder includes ("XiuXianTypes.h") into module paths ("Data/XiuXianTypes.h")."""
    root = os.path.join(OUT, 'Source', 'XiuXian')
    where = {}
    for dirpath, _, names in os.walk(root):
        for n in names:
            if n.endswith(('.h', '.cpp')):
                where.setdefault(n, []).append(os.path.relpath(os.path.join(dirpath, n), root).replace(os.sep, '/'))
    for dirpath, _, names in os.walk(root):
        for n in names:
            if not n.endswith(('.h', '.cpp')):
                continue
            path = os.path.join(dirpath, n)
            here = os.path.relpath(dirpath, root).replace(os.sep, '/')
            with open(path, encoding='utf8') as f:
                text = f.read()

            def fix(m):
                inc = m.group(1)
                if '/' in inc or inc.endswith('.generated.h') or inc not in where:
                    return m.group(0)
                if any(c.startswith(here + '/') and c.count('/') == here.count('/') + 1 for c in where[inc]) or here == '.':
                    return m.group(0)
                return '#include "%s"' % where[inc][0]

            new = re.sub(r'^#include "([^"]+)"', fix, text, flags=re.M)
            if new != text:
                with open(path, 'w', encoding='utf8', newline='\n') as f:
                    f.write(new)
                print('rewrote includes in', os.path.relpath(path, ROOT))


_resolve_closure()
_rewrite_bare_includes()
