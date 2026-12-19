// Source/XiuXian/Core/XiuXianSaveGame.h
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "Data/XiuXianTypes.h"
#include "Data/XiuXianPlayerSaveData.h"
#include "Systems/XiuXianKarmaTypes.h"
#include "XiuXianSaveGame.generated.h"

#define XIUXIAN_SAVE_VERSION 1

/** Everything persisted in one save slot. */
UCLASS()
class XIUXIAN_API UXiuXianSaveGame : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 SaveVersion = XIUXIAN_SAVE_VERSION;
    UPROPERTY() FString BuildId;               // "5.9.0-XiuXian-0.1.0"
    UPROPERTY() FDateTime SavedAtUtc;
    UPROPERTY() FString SummaryLabel;          // e.g. "Qi Refining · Layer 3 · 02:15:40" (built from String Table)

    UPROPERTY() FPlayerSaveData Player;
    UPROPERTY() TArray<FCausalEvent> KarmaEvents;       // the ledger (FCausalEvent; no separate "FCausalEventRecord" type)
    UPROPERTY() TMap<FName, float> KarmaProjections;    // merit / sin / alignment / fortune / demerit / obsession
    UPROPERTY() TMap<FName, bool> WorldFlags;
    UPROPERTY() TMap<FName, float> WorldStatistics;
    UPROPERTY() TArray<FName> WorldRegistry;            // named artifacts / famous items
    UPROPERTY() TMap<FName, FQuestProgress> QuestProgress;   // FQuestProgress: Appendix G §G.3
    UPROPERTY() TMap<FName, FHerbPlotState> HerbPlots;
    UPROPERTY() TMap<FName, FTerritoryState> Territories;
    UPROPERTY() TMap<FName, FSettlementState> Settlements;
    UPROPERTY() TMap<FName, FBusinessState> Businesses;
    UPROPERTY() TMap<FName, FCaveDwellingState> Caves;
};

/** Lightweight description used by WBP_SaveSlots. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSaveSlotInfo
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadOnly) FString SlotName;
    UPROPERTY(BlueprintReadOnly) FDateTime SavedAtUtc;
    UPROPERTY(BlueprintReadOnly) bool bValid = false;
    UPROPERTY(BlueprintReadOnly) int32 Level = 0;
    UPROPERTY(BlueprintReadOnly) int32 RealmStage = 0;
    UPROPERTY(BlueprintReadOnly) double PlayTimeSeconds = 0.0;
    UPROPERTY(BlueprintReadOnly) FString SummaryLabel;
};
