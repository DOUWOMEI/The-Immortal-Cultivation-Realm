#!/usr/bin/env python3
"""Generate the UE5 production scaffold under UE5/ from docs/ARCHIVE_UE5.md.

Every code block is extracted verbatim from the archive. Blocks are located by
their content markers, never by line number, so the generator survives a
re-issued archive. The revised archive (docs/ARCHIVE_UE5.md) is English, so no
translation is applied.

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


def _fence_open_of(i):
    """0-based index of the opening fence of the block containing line i."""
    j = i
    while not LINES[j].startswith('```'):
        j -= 1
    return j


def at(prefix, nth=0, line_has=None, block_has=None):
    """Return the fenced block that contains a line starting with prefix.

    The archive is re-issued from time to time and its line numbers move, so blocks are
    located by content, never by line number. nth selects among matches (-1 = last);
    line_has filters matching lines, block_has filters the containing block.
    """
    hits = []
    for i, l in enumerate(LINES):
        if not l.lstrip().startswith(prefix):
            continue
        if line_has is not None and line_has not in l:
            continue
        open_idx = _fence_open_of(i)
        body = block(open_idx + 1)
        if block_has is not None and not any(block_has in b for b in body):
            continue
        hits.append(open_idx)
    if not hits:
        raise SystemExit('archive block not found: %r (line_has=%r, block_has=%r)' % (prefix, line_has, block_has))
    seen = []
    for h in hits:
        if h not in seen:
            seen.append(h)
    return block(seen[nth] + 1)


def translate(lines):
    """Pass-through: the revised archive is already English. Kept as a hook for future fixes."""
    return list(lines)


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

write('XiuXian.uproject', at('"FileVersion": 3'))

ini_engine = at('[/Script/EngineSettings.GameMapsSettings]', block_has='GameDefaultMap') + [''] + at('[/Script/Engine.CollisionProfile]', block_has='DefaultChannelResponses')
write('Config/DefaultEngine.ini', ini_engine)
write('Config/DefaultGame.ini', at('; Config/DefaultGame.ini'))
write('Config/DefaultInput.ini', at('; Config/DefaultInput.ini'))
write('Config/DefaultXiuXian.ini', at('; Config/DefaultXiuXian.ini'))

# ---------------------------------------------------------------- Source root
target = at('// Source/XiuXian.Target.cs')
split = next(i for i, l in enumerate(target) if 'XiuXianEditor.Target.cs' in l)
write('Source/XiuXian.Target.cs', target[:split])
write('Source/XiuXianEditor.Target.cs', target[split:])

write('Source/XiuXian/XiuXian.Build.cs', at('// Source/XiuXian/XiuXian.Build.cs'))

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
write('Source/XiuXian/Core/XiuXianGameplayTags.h', at('// Source/XiuXian/Core/XiuXianGameplayTags.h', nth=-1))
write('Source/XiuXian/Core/XiuXianGameplayTags.cpp', at('// Source/XiuXian/Core/XiuXianGameplayTags.cpp', nth=-1))
write('Source/XiuXian/Core/XiuXianMessages.h', at('// Source/XiuXian/Core/XiuXianMessages.h'))
write('Source/XiuXian/Core/XiuXianEventBusSubsystem.h', at('// Source/XiuXian/Core/XiuXianEventBusSubsystem.h'))
write('Source/XiuXian/Core/XiuXianProjectSettings.h', at('// Source/XiuXian/Core/XiuXianProjectSettings.h'))
write('Source/XiuXian/Core/XiuXianGameManagerSubsystem.cpp',
      ['#include "XiuXianGameManagerSubsystem.h"', '#include "Engine/LevelStreamingDynamic.h"',
       '#include "Kismet/GameplayStatics.h"', ''] + at('// Source/XiuXian/Core/XiuXianGameManagerSubsystem.cpp', nth=-1))

# GameManager header: base class block, with the "additions" private section merged in.
gm_base = at('// Source/XiuXian/Core/XiuXianGameManagerSubsystem.h', nth=0, line_has='GameInstanceSubsystem')
gm_add = at('// Source/XiuXian/Core/XiuXianGameManagerSubsystem.h', nth=-1, line_has='additions')
cut = gm_base.index('private:')
# The additions re-declare ChangeScene, which the base already declares publicly; keep one.
gm_add = [l for l in gm_add[1:] if 'void ChangeScene(FName SceneId);' not in l]
gm_header = gm_base[:cut] + gm_add + ['};']
write('Source/XiuXian/Core/XiuXianGameManagerSubsystem.h', gm_header)

# SaveManager header: keep only the subsystem class; UXiuXianSaveGame lives in its own header.
sm = at('// Source/XiuXian/Core/XiuXianSaveManagerSubsystem.h')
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
       '#include "Kismet/GameplayStatics.h"', ''] + at('// Source/XiuXian/Core/XiuXianSaveManagerSubsystem.cpp', nth=-1, block_has='Initialize') + [''] + at('// Source/XiuXian/Core/XiuXianSaveManagerSubsystem.cpp', nth=0, block_has='SaveGameToSlot') + SAVE_LISTENERS)

write('Source/XiuXian/Core/XiuXianAudioManagerSubsystem.h', at('// Source/XiuXian/Core/XiuXianAudioManagerSubsystem.h'))

# ---------------------------------------------------------------- Data
write('Source/XiuXian/Data/XiuXianPlayerSaveData.h', at('// Source/XiuXian/Data/XiuXianPlayerSaveData.h'))
write('Source/XiuXian/Data/XiuXianRealmRow.h', at('// Source/XiuXian/Data/XiuXianRealmRow.h', line_has='DT_Realms'))
write('Source/XiuXian/Data/XiuXianItemRow.h', at('// Source/XiuXian/Data/XiuXianItemRow.h'))
write('Source/XiuXian/Data/XiuXianQualityGradeRow.h', at('// Source/XiuXian/Data/XiuXianQualityGradeRow.h'))
write('Source/XiuXian/Data/XiuXianQualityFields.h', at('// Source/XiuXian/Data/XiuXianQualityFields.h'))
write('Source/XiuXian/Data/XiuXianTypes.h', at('// Source/XiuXian/Data/XiuXianTypes.h', line_has='small shared structs') + [''] + at('// Source/XiuXian/Data/XiuXianTypes.h', line_has='generic helpers'))
write('Source/XiuXian/Core/XiuXianSaveGame.h', at('// Source/XiuXian/Core/XiuXianSaveGame.h'))
write('Source/XiuXian/World/XiuXianSceneCatalog.h', at('// Source/XiuXian/World/XiuXianSceneCatalog.h'))
write('Source/XiuXian/Systems/XiuXianKarmaTypes.h', at('// Source/XiuXian/Systems/XiuXianKarmaTypes.h'))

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
