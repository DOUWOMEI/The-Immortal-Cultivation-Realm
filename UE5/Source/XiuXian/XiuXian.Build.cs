// Source/XiuXian/XiuXian.Build.cs
using UnrealBuildTool;

public class XiuXian : ModuleRules
{
    public XiuXian(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

        PublicDependencyModuleNames.AddRange(new string[]
        {
            "Core",
            "CoreUObject",
            "Engine",
            "InputCore",
            "EnhancedInput",
            "GameplayTags",
            "GameplayMessageRuntime",   // GameplayMessageRouter plugin (UGameplayMessageSubsystem)
            "UMG",
            "Slate",
            "SlateCore",
            "CommonUI",                 // Common UI plugin
            "Niagara",
            "AIModule",
            "NavigationSystem",
            "PCG",
            "StateTreeModule",          // StateTree plugin (runtime)
            "GameplayTasks",
            "PhysicsCore",
            "RenderCore",
            "DeveloperSettings"         // UDeveloperSettings (UXiuXianProjectSettings, §B.6)
        });

        PrivateDependencyModuleNames.AddRange(new string[]
        {
            "Json",
            "JsonUtilities",
            "AssetRegistry",
            "ApplicationCore"
        });

        if (Target.bBuildEditor)
        {
            PrivateDependencyModuleNames.AddRange(new string[]
            {
                "UnrealEd",
                "EditorScriptingUtilities",
                "EditorSubsystem",
                "StateTreeEditorModule"
            });
        }
    }
}
