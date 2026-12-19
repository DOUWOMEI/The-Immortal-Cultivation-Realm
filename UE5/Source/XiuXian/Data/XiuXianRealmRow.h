#pragma once
#include "CoreMinimal.h"

#include "Engine/DataTable.h"
#include "XiuXianRealmRow.generated.h"
// Source/XiuXian/Data/XiuXianRealmRow.h  (DataTable DT_Realms)
USTRUCT(BlueprintType)
struct XIUXIAN_API FRealmRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly) FText RealmName;          // Display name (String Table)
    UPROPERTY(EditAnywhere, BlueprintReadOnly) FText StageName;          // Early/Mid/Late/Peak/Nine Layers
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 MajorIndex = 1;     // Major realm index 1-9
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 MinorIndex = 0;     // Minor stage index
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float BasePower = 1.f;    // Peak baseline B of this realm
    UPROPERTY(EditAnywhere, BlueprintReadOnly) float StageCoeff = 1.f;   // Minor stage coefficient c
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TArray<FName> UnlockedFeatures;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TSoftObjectPtr<UWorld> BreakthroughLevel;

    float CalcPower() const { return BasePower * StageCoeff; }
};
