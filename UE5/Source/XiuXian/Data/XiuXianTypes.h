// Source/XiuXian/Data/XiuXianTypes.h — small shared structs referenced by the rules libraries
#pragma once
#include "CoreMinimal.h"
#include "XiuXianTypes.generated.h"

/** Result of UXiuXianHeavenDaoSubsystem::CalcTribulation(). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FTribulationData
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Difficulty = 1;      // intensity, carries into FGameplayEvent/Value
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Types;       // Lightning Tribulation / Inner-Demon Tribulation / Karma-Fire Tribulation ...
    FTribulationData() = default;
    FTribulationData(int32 InDifficulty, const TArray<FName>& InTypes) : Difficulty(InDifficulty), Types(InTypes) {}
};

/** A faction's offer to a prodigy (UXiuXianProdigySubsystem::ContendDisciples). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FDiscipleOffer
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName FactionId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText DisplayName;     // String Table
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName OfferedRank;     // rank row in DT_FactionRanks
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Benefits; // technique / pill / protection ids
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float OfferValue = 0.f;
};

/** Runtime state of a prodigy under protection. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FProdigyState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Id;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName RootTier;        // root grade tag
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TObjectPtr<AActor> Guardian = nullptr;  // current protector
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Artifacts;  // protective charms granted
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> ProtectOrs; // factions / NPCs shielding the prodigy
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Exposure = 0.f;     // 0–100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bCoverBlown = false;
};

/** Faction snapshot used by the prodigy contest and conquest logic. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FFactionState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName FactionId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName FactionType;     // Righteous / Heretic / Ghost Path / Demon Race ...
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Alignment = 0.f; // -100 .. +100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Power = 50.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 MaxRealm = 3;    // major realm index cap
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Allies;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Enemies;

    bool Wants(const FProdigyState& Prodigy) const;
    FDiscipleOffer MakeOffer() const;
};

/** Runtime state of a sect at war. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSectState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Id;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText DisplayName;     // String Table
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Power = 50.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float TreasureValue = 50.f;   // 0–100 (DecideOutcome)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Alignment = 0.f;        // -100 .. +100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Tier = 1;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Allies;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Vassals;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bAnnihilated = false;
};

/** Static sect definition used when integrating a conquered sect (a row-backed copy of FSectRow). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FSectData
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Id;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText DisplayName;     // String Table
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float TreasureValue = 50.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Power = 50.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Disciples = 100;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Assets;   // resources / buildings / techniques
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Holdings; // territory ids
};

/** One emotional memory record kept by a smart NPC. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FMemoryRecord
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName EventType;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName SourceId;        // who caused it
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Emotion;         // emotion tag
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Intensity = 0.f; // 0–100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 GameDay = 0;
};

/** A gameplay event delivered to a smart NPC's brain. */
USTRUCT(BlueprintType)
struct XIUXIAN_API FNpcEvent
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName EventType;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName SourceId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName TargetId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName EmotionType;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Intensity = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bHarmsPlayer = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bNegative = false;
};

/** Output of UXiuXianSmartNpcComponent::Evaluate(Event). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FEmotionDelta
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Emotion;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Intensity = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Favor = 0.f;     // favor delta toward the player / source
};

/** One ripple propagated by UXiuXianRippleSubsystem::Propagate(). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FRippleEvent
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Actor;           // origin entity
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Kind;            // event kind (face_lost, price_shock, ...)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Path;            // relationship / economy / ecology
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Magnitude = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 GameDay = 0;
};

/** A threshold-triggered emergent event returned by FWorldState::CheckThresholds(). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FEmergentEvent
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName EventId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Kind;            // unrest / beast_tide / market_crash ...
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName RegionId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Threshold = 0.f;
};

/** Snapshot of the world used by WorldState decisions (sect master AI, thresholds). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FWorldState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 GameYear = 1;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, float> RegionQi;      // region id -> qi density
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float PublicResentment = 0.f;     // Public Resentment
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Repression = 0.f;           // Repression
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, float> Prices;        // item id -> price index
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float EvilDeeds = 0.f;

    TArray<FEmergentEvent> CheckThresholds() const;
};

/** A shop-to-shop conflict (UXiuXianBusinessConflictLibrary). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FBusinessConflict
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName AttackerShop;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName DefenderShop;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float DisputeValue = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Hatred = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Level = 1;       // 1–5, see RetaliationLevel()
};

/** A candidate for a faction rank promotion (UXiuXianFactionLibrary::CanPromote). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FCharacterCandidate
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName CharacterId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Realm = 1;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Kills = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Wealth = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float SoulPower = 0.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Bloodline = 0.f;
};

/** Opportunity window state of an assassination target (UXiuXianAssassinationLibrary::FindWindow). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FAssassinationTargetState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName TargetId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bIsAlone = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bIsInjured = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bIsBreakingThrough = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bIsRedNamed = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) bool bIsDrunk = false;
};

/** Template used by UXiuXianTechniqueGenerator::Generate(). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FTechniqueTemplate
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName TemplateId;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Category;        // mental method / spell / movement art
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> AllowedElements;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float BaseMultiplier = 1.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, float> BaseStats;
};

/** Visual entry for one rune shape on the anvil (AXiuXianTechCarrierActor::BuildVisual). */
USTRUCT(BlueprintType)
struct XIUXIAN_API FShapeSpriteEntry
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TObjectPtr<UStaticMesh> Mesh = nullptr;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TSoftObjectPtr<UTexture2D> Icon;
};

// Source/XiuXian/Data/XiuXianTypes.h — generic helpers (implementation)
template <typename TKey, typename TValue>
FORCEINLINE TValue LookupOr(const TMap<TKey, TValue>& Map, const TKey& Key, const TValue& Default)
{
    const TValue* Found = Map.Find(Key);
    return Found ? *Found : Default;
}

inline EXiuXianElement ElementFromName(const FName& Name)
{
    static const TMap<FName, EXiuXianElement> Table = {
        { TEXT("Metal"), EXiuXianElement::Metal },   { TEXT("Wood"), EXiuXianElement::Wood },
        { TEXT("Water"), EXiuXianElement::Water },   { TEXT("Fire"), EXiuXianElement::Fire },
        { TEXT("Earth"), EXiuXianElement::Earth },   { TEXT("Thunder"), EXiuXianElement::Thunder },
        { TEXT("Ice"), EXiuXianElement::Ice },     { TEXT("Wind"), EXiuXianElement::Wind },
        { TEXT("Star"), EXiuXianElement::Star },    { TEXT("Chaos"), EXiuXianElement::Chaos }
    };
    if (const EXiuXianElement* Found = Table.Find(Name)) { return *Found; }
    UE_LOG(LogXiuXian, Warning, TEXT("ElementFromName: unknown element '%s' → Metal"), *Name.ToString());
    return EXiuXianElement::Metal;
}

inline int32 RankForScore(float Score)
{
    return FMath::Clamp(FMath::FloorToInt(Score / 10.f), 0, 6);
}
