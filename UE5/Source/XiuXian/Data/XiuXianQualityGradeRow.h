#pragma once
#include "CoreMinimal.h"

#include "Engine/DataTable.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "XiuXianQualityGradeRow.generated.h"
// Source/XiuXian/Data/XiuXianQualityGradeRow.h  (DataTable DT_QualityGrades — single source of truth)
USTRUCT(BlueprintType)
struct XIUXIAN_API FQualityGradeRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 Rank = 0;              // 0-7
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FText Name;                  // Display name (String Table)
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FLinearColor Color = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FLinearColor GlowColor = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float PowerMultiplier = 1.f;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FName LightPillarPreset;     // NS_* drop light pillar preset ID
};

// Source/XiuXian/Systems/XiuXianQualityLibrary.h — Palette lookup (replaces the Godot autoload Palette)
UCLASS()
class XIUXIAN_API UXiuXianQualityLibrary : public UBlueprintFunctionLibrary
{
    GENERATED_BODY()
public:
    /** Reads DT_QualityGrades (8 tiers) and clamps Rank to 0-7. */
    UFUNCTION(BlueprintPure, meta = (WorldContext = "WorldContextObject"))
    static FQualityGradeRow GetGrade(const UObject* WorldContextObject, int32 Rank);
};
