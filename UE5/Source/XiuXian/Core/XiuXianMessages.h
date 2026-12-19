// Source/XiuXian/Core/XiuXianMessages.h
#pragma once
#include "CoreMinimal.h"
#include "Systems/XiuXianWuxingLibrary.h"     // EXiuXianElement
#include "Data/XiuXianSpiritRoot.h"        // FSpiritRootData, EXiuXianRootType
#include "Data/XiuXianStorageBagRow.h"     // FStorageBagRow
#include "Systems/XiuXianKarmaTypes.h"        // FCausalEvent
#include "Data/XiuXianDisguiseState.h"     // FDisguiseState
#include "Data/XiuXianTerritoryState.h"    // FTerritoryState
#include "XiuXianMessages.generated.h"

/** Generic payload for channels without a dedicated message struct (column "G" in §A.4).
 *  Source = emitter / instigator id, Target = affected entity or row name,
 *  Key = sub-classification (item row, option id, outcome ...), Value = magnitude / delta / rank. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FXiuXianEventPayload
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName Source;
    UPROPERTY(BlueprintReadOnly) FName Target;
    UPROPERTY(BlueprintReadOnly) FName Key;
    UPROPERTY(BlueprintReadOnly) float Value = 0.f;

    FXiuXianEventPayload() = default;
    FXiuXianEventPayload(FName InSource, FName InTarget, FName InKey = NAME_None, float InValue = 0.f)
        : Source(InSource), Target(InTarget), Key(InKey), Value(InValue) {}
};

/** Event.Realm.Broken — OldStage / NewStage are flat realm indices (MajorIndex * 4 + MinorIndex,
 *  see Part Two §1 and Appendix E.2); bIsMajor = a major-realm breakthrough. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FRealmBrokenMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) int32 OldStage = 0;
    UPROPERTY(BlueprintReadOnly) int32 NewStage = 0;
    UPROPERTY(BlueprintReadOnly) bool bIsMajor = false;
};

/** Event.Scene.Changed — the streamed scene sublevel is now visible. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSceneChangedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName SceneId;     // a key of DA_SceneCatalog (e.g. "SectGate")
};

/** Event.Player.LevelUp — character level (cultivation progress level), not the realm. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FPlayerLevelUpMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) int32 NewLevel = 0;
};

/** Event.Damage.Dealt — broadcast once per resolved hit, after mitigation. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FDamageDealtMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) TObjectPtr<AActor> Target = nullptr;  // victim (same-frame only)
    UPROPERTY(BlueprintReadOnly) int32 Damage = 0;                      // final integer damage
    UPROPERTY(BlueprintReadOnly) bool bIsCrit = false;                  // ×1.8 critical
    UPROPERTY(BlueprintReadOnly) float ElementCoeff = 1.f;              // 1.4 / 1.0 / 0.7 (Five Elements)
};

/** Event.Item.BagBroken — the storage bag burst; contents already redistributed. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FBagBrokenMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FStorageBagRow Bag;     // the destroyed bag row (Grade, Capacity, ...)
    UPROPERTY(BlueprintReadOnly) int32 Damage = 0;        // over-threshold attack damage
};

/** Event.Fusion.Conflict — a Five-Element combination that is mutually overcoming. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FFusionConflictMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) TArray<EXiuXianElement> Elements;   // the conflicting elements
    UPROPERTY(BlueprintReadOnly) EXiuXianElement Mediator = EXiuXianElement::Chaos; // suggested mediator
};

/** Event.Karma.Recorded — a new entry was appended to the karma ledger. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FCausalEventRecordedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FCausalEvent Event;
};

/** Event.Root.Reclassified — the Marrow-Cleansing Pill (or another fate-change) reclassified the root. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FRootReclassifiedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) EXiuXianRootType OldType = EXiuXianRootType::Shi;
    UPROPERTY(BlueprintReadOnly) EXiuXianRootType NewType = EXiuXianRootType::Shi;
};

/** Event.Root.Ascended — five-element chaos → ten-element chaos ascension. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FRootAscendedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) EXiuXianRootType OldType = EXiuXianRootType::WuXingChaos;
    UPROPERTY(BlueprintReadOnly) EXiuXianRootType NewType = EXiuXianRootType::ShiXingChaos;
};

/** Event.Prodigy.Adopted — a guardian (or a faction) takes the prodigy under protection. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FProdigyAdoptedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName ProdigyId;
    UPROPERTY(BlueprintReadOnly) TObjectPtr<AActor> Guardian = nullptr;   // same-frame only
};

/** Event.Disguise.Applied — the displayed identity changed (karma ledger untouched). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FDisguiseAppliedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FDisguiseState Identity;
};

/** Event.Disguise.Exposed — an observer saw through the disguise. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FDisguiseExposedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName ObserverId;       // who saw through it
    UPROPERTY(BlueprintReadOnly) int32 RealStage = 0;    // true realm stage index at exposure
    UPROPERTY(BlueprintReadOnly) bool bByMirror = false; // exposed by a Demon-Revealing Mirror
};

/** Event.Territory.Occupied — a territory changed owner. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FTerritoryOccupiedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FTerritoryState Territory;   // state after the occupation (LocalSupport −30)
    UPROPERTY(BlueprintReadOnly) FName Victor;                // new owning faction
};

/** Event.Sect.Conquered — a sect was resolved by conquest. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSectConqueredMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName SectId;
    UPROPERTY(BlueprintReadOnly) FName Outcome;   // e.g. annihilation / absorption / partition / surrender
};

/** Event.World.Massacre — a settlement massacre was applied (AXiuXianGameState::Massacre). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSettlementEventMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FName EventType;        // "massacre"
    UPROPERTY(BlueprintReadOnly) FText DisplayName;      // Chinese settlement name (String Table)
    UPROPERTY(BlueprintReadOnly) int64 Casualties = 0;   // dead this event
};

/** Event.Alignment.Changed — the player's faction alignment changed. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FAlignmentChangedMessage
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) float NewAlignment = 0.f;   // -100 (demonic) .. +100 (righteous)
    UPROPERTY(BlueprintReadOnly) float Delta = 0.f;          // signed change applied by this event
};
