// Source/XiuXian/Data/XiuXianPlayerSaveData.h
#pragma once
#include "CoreMinimal.h"
#include "XiuXianSpiritRoot.h"      // FSpiritRootData
#include "XiuXianDisguiseState.h"   // FDisguiseState
#include "XiuXianCharacterBackground.h" // FCharacterBackground
#include "XiuXianPlayerSaveData.generated.h"

/** Karma totals the player carries (FCausalEvent projections are kept separately in the ledger). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FXiuXianKarmaState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Virtue = 0.f;   // Virtue
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Sin = 0.f;      // Sin
};

/** One item stack in the storage bag. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FInventoryItem
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName ItemId;          // row name in ItemTable
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName ItemTable = TEXT("DT_Items");
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Count = 1;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 QualityRank = 0; // 0–7
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName StorageBagId;    // row name in DT_StorageBags (the bag that holds it)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, float> RolledStats; // quality-rolled stats
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bBound = false;   // bound items cannot be traded
};

/** The complete persistent player state. Every field here is saved by UXiuXianSaveGame. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FPlayerSaveData
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bHasCharacter = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName CharacterId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FCharacterBackground Background;

    // --- progression ---------------------------------------------------------
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Level = 1;          // character level (EXP curve)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Exp = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 ExpRequired = 100;  // recomputed by RefreshDerived()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Realm = 0;          // flat realm index = MajorIndex*4 + MinorIndex
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Power = 10.f;       // Combat Power
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Gold = 0;           // spirit stones
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Alignment = 0.f;    // -100 demonic .. +100 righteous

    // --- build & identity ----------------------------------------------------
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FSpiritRootData Root;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FXiuXianKarmaState Karma;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FDisguiseState VisualIdentity; // displayed identity only
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Techniques;      // DT_Techniques row names
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> SkillSlots;      // 4 slots + ultimate (DT_Skills rows)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TSet<FName> UnlockedFeatures;  // DT_Unlocks.FeatureId
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FInventoryItem> Inventory;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, float> FavorByNpc; // NPC id -> favor

    // --- world placement -----------------------------------------------------
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName LastSceneId = TEXT("NewbieVillage");
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FVector LastLocation = FVector::ZeroVector;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FRotator LastRotation = FRotator::ZeroRotator;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) double PlayTimeSeconds = 0.0;

    /** A character exists and is loadable. Used by AddExp() and by the save validator. */
    bool IsValid() const { return bHasCharacter && !CharacterId.IsNone(); }

    /** Recompute derived numbers after a load / level-up / realm change (ExpRequired, Power, ...). */
    void RefreshDerived(const UObject* WorldContextObject);
};
